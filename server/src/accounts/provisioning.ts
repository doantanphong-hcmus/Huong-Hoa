import { ServiceUnavailableException } from '@nestjs/common';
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
