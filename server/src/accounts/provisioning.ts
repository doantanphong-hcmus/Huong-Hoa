import {
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { randomInt } from 'node:crypto';

// Bỏ ký tự dễ nhầm (0/O, 1/l/I) vì mật khẩu tạm được đọc qua Zalo/điện thoại.
const ALPHABET = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** Mật khẩu tạm dạng xxxx-xxxx-xxxx, luôn có chữ thường, chữ hoa và số. */
export function tempPassword(): string {
  for (;;) {
    const raw = Array.from({ length: 12 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
    if (/[a-z]/.test(raw) && /[A-Z]/.test(raw) && /\d/.test(raw))
      return raw.match(/.{4}/g)!.join('-');
  }
}

// shortcut: duyệt listUsers từng trang 100 người, chậm khi Auth có hàng chục nghìn tài khoản; khi đó chuyển sang RPC tra auth.users theo email.
export async function findUserByEmail(
  admin: SupabaseClient['auth']['admin'],
  email: string,
): Promise<User | null> {
  const wanted = email.trim().toLowerCase();
  for (let page = 1; ; page++) {
    const { data, error } = await admin.listUsers({ page, perPage: 100 });
    if (error)
      throw new ServiceUnavailableException(
        'Chưa kiểm tra được tài khoản. Vui lòng thử lại.',
      );
    const found = data.users.find((u) => u.email?.toLowerCase() === wanted);
    if (found) return found;
    if (data.users.length < 100) return null;
  }
}

export const emailExists = (error: { code?: string } | null) =>
  error?.code === 'email_exists' || error?.code === 'user_already_exists';

export type AuthInviteMode = 'email' | 'temp_password';

export function getAuthInviteMode(
  env: NodeJS.ProcessEnv = process.env,
): AuthInviteMode {
  return env.AUTH_INVITE_MODE?.trim().toLowerCase() === 'email'
    ? 'email'
    : 'temp_password';
}

export function getActivationRedirectUrl(
  env: NodeJS.ProcessEnv = process.env,
): string {
  const base = (env.APP_URL?.trim() || 'http://localhost:5173').replace(
    /\/+$/,
    '',
  );
  return `${base}/activate`;
}

export interface ProvisionAuthUserParams {
  admin: SupabaseClient['auth']['admin'];
  email: string;
  fullName: string;
  mode?: AuthInviteMode;
  setupFamilyId?: string;
  redirectTo?: string;
}

export interface ProvisionAuthUserResult {
  user: User;
  created: boolean;
  tempPassword: string | null;
  inviteEmailSent: boolean;
  inviteMode: AuthInviteMode;
}

/**
 * Tạo hoặc gắn tài khoản Supabase Auth theo chế độ `AUTH_INVITE_MODE` (`email` | `temp_password`).
 * - Chế độ `email`: không gắn `email_confirm: true`; gửi link kích hoạt qua `inviteUserByEmail`.
 * - Chế độ `temp_password`: cấp mật khẩu tạm dùng 1 lần (`hh_must_change_password: true`) cho người lớn tuổi hoặc môi trường chưa cấu hình SMTP.
 */
export async function provisionAuthUser(
  params: ProvisionAuthUserParams,
): Promise<ProvisionAuthUserResult> {
  const mode = params.mode ?? getAuthInviteMode();
  const email = params.email.trim();
  const fullName = params.fullName.trim();
  const appMetadata = {
    hh_must_change_password: true,
    ...(params.setupFamilyId ? { hh_setup_family: params.setupFamilyId } : {}),
  };

  if (mode === 'email') {
    const { data, error } = await params.admin.inviteUserByEmail(email, {
      data: { full_name: fullName },
      redirectTo: params.redirectTo ?? getActivationRedirectUrl(),
    });
    if (data.user && !error) {
      const { error: updateError } = await params.admin.updateUserById(
        data.user.id,
        {
          app_metadata: {
            ...data.user.app_metadata,
            ...appMetadata,
          },
        },
      );
      if (updateError) {
        await params.admin.deleteUser(data.user.id);
        throw new ServiceUnavailableException(
          'Chưa hoàn tất thiết lập tài khoản mới. Vui lòng thử lại.',
        );
      }
      return {
        user: data.user,
        created: true,
        tempPassword: null,
        inviteEmailSent: true,
        inviteMode: 'email',
      };
    }

    if (!emailExists(error)) {
      throw new BadRequestException(
        error?.message ?? 'Không tạo được tài khoản.',
      );
    }

    const existing = await findUserByEmail(params.admin, email);
    if (!existing) {
      throw new BadRequestException('Không tạo được tài khoản.');
    }

    return {
      user: existing,
      created: false,
      tempPassword: null,
      inviteEmailSent: false,
      inviteMode: 'email',
    };
  }

  const password = tempPassword();
  const { data, error } = await params.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
    // Only the Auth admin can set these markers. They grant no family role.
    app_metadata: appMetadata,
  });
  if (data.user && !error) {
    return {
      user: data.user,
      created: true,
      tempPassword: password,
      inviteEmailSent: false,
      inviteMode: 'temp_password',
    };
  }

  if (!emailExists(error)) {
    throw new BadRequestException(
      error?.message ?? 'Không tạo được tài khoản.',
    );
  }

  const existing = await findUserByEmail(params.admin, email);
  if (!existing) {
    throw new BadRequestException('Không tạo được tài khoản.');
  }

  if (
    params.setupFamilyId &&
    !existing.last_sign_in_at &&
    existing.app_metadata?.hh_setup_family === params.setupFamilyId
  ) {
    // Mời lại người do chính gia đình này tạo mà chưa từng đăng nhập: cấp mật khẩu tạm mới.
    const reset = await params.admin.updateUserById(existing.id, {
      password,
      app_metadata: {
        ...existing.app_metadata,
        hh_must_change_password: true,
      },
    });
    if (reset.error) {
      throw new ServiceUnavailableException(
        'Chưa cấp lại được mật khẩu tạm. Vui lòng thử lại.',
      );
    }
    return {
      user: existing,
      created: false,
      tempPassword: password,
      inviteEmailSent: false,
      inviteMode: 'temp_password',
    };
  }

  // Người đã có tài khoản (ví dụ Admin bên nội): giữ nguyên mật khẩu của họ.
  return {
    user: existing,
    created: false,
    tempPassword: null,
    inviteEmailSent: false,
    inviteMode: 'temp_password',
  };
}
