import { HttpStatus, Injectable } from '@nestjs/common';
import {
  createHash,
  createHmac,
  randomInt,
  randomUUID,
  timingSafeEqual,
} from 'node:crypto';
import {
  hashPasswordLocal,
  LocalDbService,
  verifyPasswordLocal,
} from '../../local-db/local-db.service.js';
import { throwV2Error } from '../common/v2-errors.js';
import { V2MailService } from '../mail/v2-mail.service.js';
import type {
  V2AuthContext,
  V2ChangePasswordDto,
  V2ForgotPasswordDto,
  V2LoginDto,
  V2ResendOtpDto,
  V2ResetPasswordDto,
  V2SessionDto,
  V2SignupDto,
  V2UpdateProfileDto,
  V2UserDto,
  V2VerifyOtpDto,
} from './v2-auth.dto.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ACCESS_TTL_SECONDS = 60 * 60; // 1 giờ
const REFRESH_TTL_SECONDS = 60 * 60 * 24 * 14; // 14 ngày
const MAX_LOGIN_ATTEMPTS = 5;
const LOGIN_BAN_MS = 60 * 1000;
const LOGIN_WINDOW_MS = 2 * 60 * 1000;
const OTP_RESEND_COOLDOWN_MS = 60 * 1000;

interface JwtPayload {
  sub: string;
  email: string;
  session_id: string;
  typ: 'access' | 'refresh';
  iat: number;
  exp: number;
}

interface LoginAttemptState {
  failures: number;
  firstFailureAt: number;
  bannedUntil: number;
}

@Injectable()
export class V2AuthService {
  private readonly loginAttempts = new Map<string, LoginAttemptState>();

  constructor(
    private readonly db: LocalDbService,
    private readonly mail: V2MailService,
  ) {}

  private jwtSecret(): string {
    return (
      process.env.LOCAL_JWT_SECRET?.trim() ||
      'huong-hoa-local-preview-jwt-secret-change-in-prod'
    );
  }

  private signJwt(payload: JwtPayload): string {
    const header = Buffer.from(
      JSON.stringify({ alg: 'HS256', typ: 'JWT' }),
    ).toString('base64url');
    const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const sig = createHmac('sha256', this.jwtSecret())
      .update(`${header}.${body}`)
      .digest('base64url');
    return `${header}.${body}.${sig}`;
  }

  private verifyJwt(token: string, expectedType: 'access' | 'refresh'): JwtPayload {
    const parts = token.split('.');
    if (parts.length !== 3) {
      throwV2Error(HttpStatus.UNAUTHORIZED, 'Phiên đăng nhập không hợp lệ.', {
        code: 'INVALID_TOKEN',
      });
    }
    const [header, body, sig] = parts;
    const expectedSig = createHmac('sha256', this.jwtSecret())
      .update(`${header}.${body}`)
      .digest('base64url');
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
      throwV2Error(HttpStatus.UNAUTHORIZED, 'Phiên đăng nhập không hợp lệ.', {
        code: 'INVALID_SIGNATURE',
      });
    }
    let decoded: JwtPayload;
    try {
      decoded = JSON.parse(
        Buffer.from(body, 'base64url').toString('utf8'),
      ) as JwtPayload;
    } catch {
      throwV2Error(HttpStatus.UNAUTHORIZED, 'Phiên đăng nhập không hợp lệ.', {
        code: 'MALFORMED_TOKEN',
      });
    }
    const nowSec = Math.floor(Date.now() / 1000);
    if (decoded.typ !== expectedType || !decoded.sub || !decoded.session_id) {
      throwV2Error(HttpStatus.UNAUTHORIZED, 'Loại phiên đăng nhập không hợp lệ.', {
        code: 'INVALID_TOKEN_TYPE',
      });
    }
    if (decoded.exp <= nowSec) {
      throwV2Error(
        HttpStatus.UNAUTHORIZED,
        'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
        { code: 'SESSION_EXPIRED' },
      );
    }
    return decoded;
  }

  private hashOtp(email: string, code: string): string {
    return createHash('sha256')
      .update(`${email.toLowerCase()}:${code}:${this.jwtSecret()}`)
      .digest('hex');
  }

  private isLocalPreviewMode(): boolean {
    return process.env.NODE_ENV !== 'production' && process.env.DB_MODE !== 'supabase-only';
  }

  private validatePasswordStrength(password: string, field = 'password') {
    if (password.length < 8 || password.length > 128) {
      throwV2Error(
        HttpStatus.BAD_REQUEST,
        'Mật khẩu cần từ 8 đến 128 ký tự.',
        { code: 'WEAK_PASSWORD', field },
      );
    }
    if (!/[A-Za-zÀ-ỹ]/.test(password) || !/[0-9]/.test(password)) {
      throwV2Error(
        HttpStatus.BAD_REQUEST,
        'Mật khẩu cần chứa ít nhất 1 chữ cái và 1 chữ số để đảm bảo an toàn.',
        { code: 'WEAK_PASSWORD', field },
      );
    }
  }

  private async loadUserById(userId: string): Promise<V2UserDto | null> {
    const res = await this.db.query<{
      id: string;
      email: string;
      full_name: string;
      phone: string | null;
      avatar_path: string | null;
      email_verified_at: string | null;
      ui_preferences: { elderlyMode?: boolean; highContrast?: boolean } | null;
      must_change_password: boolean | null;
    }>(
      `SELECT up.id, up.email, up.full_name, up.phone, up.avatar_path, up.email_verified_at::text, up.ui_preferences,
              COALESCE(lac.must_change_password, false) AS must_change_password
       FROM public.user_profiles up
       LEFT JOIN private.local_auth_credentials lac ON lac.user_id = up.id
       WHERE up.id = $1`,
      [userId],
    );
    const row = res.rows[0];
    if (!row) return null;
    return {
      id: row.id,
      email: row.email,
      full_name: row.full_name,
      phone: row.phone,
      avatar_path: row.avatar_path,
      must_change_password: Boolean(row.must_change_password),
      email_verified_at: row.email_verified_at,
      ui_preferences: row.ui_preferences ?? { elderlyMode: false, highContrast: false },
    };
  }

  private async listUserFamilies(userId: string) {
    const res = await this.db.query(
      `SELECT f.id, f.slug, f.name, f.lineage_name, f.hometown, f.region_dialect,
              fm.role, fm.status AS membership_status,
              fs.plan_code, pc.name AS plan_name, fs.status AS subscription_status,
              (SELECT count(*)::int FROM public.family_members m WHERE m.family_id = f.id AND m.deleted_at IS NULL) AS member_count
       FROM public.family_memberships fm
       JOIN public.families f ON f.id = fm.family_id
       JOIN public.family_subscriptions fs ON fs.family_id = f.id
       JOIN public.plan_catalog pc ON pc.code = fs.plan_code
       WHERE fm.user_id = $1 AND fm.status <> 'removed' AND f.archived_at IS NULL
       ORDER BY fm.joined_at ASC`,
      [userId],
    );
    return res.rows;
  }

  private issueSession(user: V2UserDto): V2SessionDto {
    const nowSec = Math.floor(Date.now() / 1000);
    const sessionId = randomUUID();
    const accessExp = nowSec + ACCESS_TTL_SECONDS;
    const refreshExp = nowSec + REFRESH_TTL_SECONDS;

    const access_token = this.signJwt({
      sub: user.id,
      email: user.email,
      session_id: sessionId,
      typ: 'access',
      iat: nowSec,
      exp: accessExp,
    });
    const refresh_token = this.signJwt({
      sub: user.id,
      email: user.email,
      session_id: sessionId,
      typ: 'refresh',
      iat: nowSec,
      exp: refreshExp,
    });

    return {
      access_token,
      refresh_token,
      expires_at: accessExp,
      user,
    };
  }

  private async createOtpCode(
    email: string,
    purpose: 'signup' | 'reset_password',
  ): Promise<string> {
    const normalized = email.trim().toLowerCase();
    const recent = await this.db.query<{ created_at: string }>(
      `SELECT created_at::text FROM private.local_otp_codes
       WHERE lower(email) = $1 AND purpose = $2
       ORDER BY created_at DESC LIMIT 1`,
      [normalized, purpose],
    );
    if (recent.rows[0]) {
      const elapsed = Date.now() - new Date(recent.rows[0].created_at).getTime();
      if (elapsed < OTP_RESEND_COOLDOWN_MS) {
        const wait = Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsed) / 1000);
        throwV2Error(
          HttpStatus.TOO_MANY_REQUESTS,
          `Bạn vừa yêu cầu mã xác thực. Vui lòng đợi ${wait} giây trước khi gửi lại.`,
          { code: 'OTP_COOLDOWN', field: 'otp', retryAfterSeconds: wait },
        );
      }
    }

    const code = String(randomInt(100000, 1000000));
    await this.db.query(
      `INSERT INTO private.local_otp_codes (email, purpose, code_hash, expires_at)
       VALUES ($1, $2, $3, now() + interval '10 minutes')`,
      [normalized, purpose, this.hashOtp(normalized, code)],
    );
    return code;
  }

  async signup(dto: V2SignupDto) {
    const fullName = dto.full_name?.trim() ?? '';
    const email = dto.email?.trim().toLowerCase() ?? '';
    const password = dto.password ?? '';
    const confirm = dto.confirm_password ?? '';

    if (fullName.length < 2 || fullName.length > 120) {
      throwV2Error(
        HttpStatus.BAD_REQUEST,
        'Vui lòng nhập họ và tên đầy đủ (từ 2 đến 120 ký tự).',
        { code: 'INVALID_FULL_NAME', field: 'full_name' },
      );
    }
    if (!email || !EMAIL_RE.test(email)) {
      throwV2Error(
        HttpStatus.BAD_REQUEST,
        'Địa chỉ email chưa đúng định dạng (ví dụ: tenban@gmail.com).',
        { code: 'INVALID_EMAIL', field: 'email' },
      );
    }
    this.validatePasswordStrength(password, 'password');
    if (password !== confirm) {
      throwV2Error(
        HttpStatus.BAD_REQUEST,
        'Mật khẩu nhập lại chưa khớp với mật khẩu đã chọn.',
        { code: 'PASSWORD_MISMATCH', field: 'confirm_password' },
      );
    }

    const existing = await this.db.query<{ id: string; email_verified_at: string | null }>(
      'SELECT id, email_verified_at::text FROM public.user_profiles WHERE lower(email) = $1',
      [email],
    );
    if (existing.rows[0]) {
      if (existing.rows[0].email_verified_at) {
        throwV2Error(
          HttpStatus.CONFLICT,
          'Email này đã được đăng ký tài khoản Hương Hỏa. Vui lòng đăng nhập hoặc bấm Quên mật khẩu.',
          { code: 'EMAIL_EXISTS', field: 'email' },
        );
      }
      // Chưa xác thực email: cập nhật lại tên/mật khẩu mới và cấp OTP mới
      await this.db.query(
        'UPDATE public.user_profiles SET full_name = $1, updated_at = now() WHERE id = $2',
        [fullName, existing.rows[0].id],
      );
      await this.db.query(
        `UPDATE private.local_auth_credentials SET password_hash = $1, updated_at = now() WHERE user_id = $2`,
        [hashPasswordLocal(password), existing.rows[0].id],
      );
      const otp = await this.createOtpCode(email, 'signup');
      const mailRes = await this.mail.sendOtpEmail({
        to: email,
        fullName,
        otp,
        purpose: 'signup',
      });
      return {
        ok: true,
        requires_verification: true,
        email,
        email_sent: mailRes.sent,
        expires_in_seconds: 600,
        ...(!mailRes.sent && this.isLocalPreviewMode() ? { dev_otp_preview: otp } : {}),
      };
    }

    const userId = randomUUID();
    await this.db.query(
      `INSERT INTO public.user_profiles (id, email, full_name) VALUES ($1, $2, $3)`,
      [userId, email, fullName],
    );
    await this.db.query(
      `INSERT INTO private.local_auth_credentials (user_id, password_hash, must_change_password) VALUES ($1, $2, false)`,
      [userId, hashPasswordLocal(password)],
    );

    const otp = await this.createOtpCode(email, 'signup');
    const mailRes = await this.mail.sendOtpEmail({
      to: email,
      fullName,
      otp,
      purpose: 'signup',
    });
    return {
      ok: true,
      requires_verification: true,
      email,
      email_sent: mailRes.sent,
      expires_in_seconds: 600,
      ...(!mailRes.sent && this.isLocalPreviewMode() ? { dev_otp_preview: otp } : {}),
    };
  }

  async verifyOtp(dto: V2VerifyOtpDto) {
    const email = dto.email?.trim().toLowerCase() ?? '';
    const otp = dto.otp?.trim() ?? '';
    if (!email || !EMAIL_RE.test(email)) {
      throwV2Error(HttpStatus.BAD_REQUEST, 'Email không hợp lệ.', {
        code: 'INVALID_EMAIL',
        field: 'email',
      });
    }
    if (!/^\d{6}$/.test(otp)) {
      throwV2Error(
        HttpStatus.BAD_REQUEST,
        'Mã xác thực gồm đúng 6 chữ số. Vui lòng kiểm tra lại.',
        { code: 'INVALID_OTP_FORMAT', field: 'otp' },
      );
    }

    const codeHash = this.hashOtp(email, otp);
    const match = await this.db.query<{ id: string }>(
      `SELECT id FROM private.local_otp_codes
       WHERE lower(email) = $1 AND purpose = 'signup' AND code_hash = $2
         AND used_at IS NULL AND expires_at > now()
       ORDER BY created_at DESC LIMIT 1`,
      [email, codeHash],
    );
    if (!match.rows[0]) {
      throwV2Error(
        HttpStatus.BAD_REQUEST,
        'Mã xác thực không chính xác hoặc đã hết hạn. Vui lòng kiểm tra hoặc bấm gửi lại mã mới.',
        { code: 'INVALID_OR_EXPIRED_OTP', field: 'otp' },
      );
    }

    await this.db.query('UPDATE private.local_otp_codes SET used_at = now() WHERE id = $1', [
      match.rows[0].id,
    ]);
    const userRes = await this.db.query<{ id: string }>(
      `UPDATE public.user_profiles SET email_verified_at = COALESCE(email_verified_at, now()), updated_at = now()
       WHERE lower(email) = $1 RETURNING id`,
      [email],
    );
    const userId = userRes.rows[0]?.id;
    const user = userId ? await this.loadUserById(userId) : null;
    if (!user) {
      throwV2Error(HttpStatus.NOT_FOUND, 'Không tìm thấy tài khoản.', {
        code: 'USER_NOT_FOUND',
      });
    }

    return {
      session: this.issueSession(user),
      families: await this.listUserFamilies(user.id),
    };
  }

  async resendOtp(dto: V2ResendOtpDto) {
    const email = dto.email?.trim().toLowerCase() ?? '';
    const purpose = dto.purpose === 'reset_password' ? 'reset_password' : 'signup';
    if (!email || !EMAIL_RE.test(email)) {
      throwV2Error(HttpStatus.BAD_REQUEST, 'Vui lòng nhập email hợp lệ.', {
        code: 'INVALID_EMAIL',
        field: 'email',
      });
    }
    const otp = await this.createOtpCode(email, purpose);
    const mailRes = await this.mail.sendOtpEmail({ to: email, otp, purpose });
    return {
      ok: true,
      email,
      email_sent: mailRes.sent,
      expires_in_seconds: 600,
      ...(!mailRes.sent && this.isLocalPreviewMode() ? { dev_otp_preview: otp } : {}),
    };
  }

  async login(dto: V2LoginDto, ip: string) {
    const email = dto.email?.trim().toLowerCase() ?? '';
    const password = dto.password ?? '';

    if (!email || !EMAIL_RE.test(email)) {
      throwV2Error(
        HttpStatus.BAD_REQUEST,
        'Vui lòng nhập địa chỉ email hợp lệ để đăng nhập.',
        { code: 'INVALID_EMAIL', field: 'email' },
      );
    }
    if (!password) {
      throwV2Error(HttpStatus.BAD_REQUEST, 'Vui lòng nhập mật khẩu.', {
        code: 'PASSWORD_REQUIRED',
        field: 'password',
      });
    }

    const trackerKey = `${ip}:${email}`;
    const now = Date.now();
    const state = this.loginAttempts.get(trackerKey);
    if (state && state.bannedUntil > now) {
      const waitSec = Math.ceil((state.bannedUntil - now) / 1000);
      throwV2Error(
        HttpStatus.TOO_MANY_REQUESTS,
        `Bạn đã nhập sai mật khẩu quá ${MAX_LOGIN_ATTEMPTS} lần. Tài khoản tạm khóa đăng nhập trong ${waitSec} giây để bảo vệ an toàn.`,
        {
          code: 'LOGIN_TEMP_BANNED',
          field: 'password',
          retryAfterSeconds: waitSec,
        },
      );
    }

    const row = (
      await this.db.query<{
        id: string;
        email_verified_at: string | null;
        password_hash: string | null;
      }>(
        `SELECT up.id, up.email_verified_at::text, lac.password_hash
         FROM public.user_profiles up
         LEFT JOIN private.local_auth_credentials lac ON lac.user_id = up.id
         WHERE lower(up.email) = $1`,
        [email],
      )
    ).rows[0];

    const validPassword =
      Boolean(row?.password_hash) && verifyPasswordLocal(password, row.password_hash!);

    if (!row || !validPassword) {
      const prev =
        state && now - state.firstFailureAt <= LOGIN_WINDOW_MS
          ? state
          : { failures: 0, firstFailureAt: now, bannedUntil: 0 };
      const failures = prev.failures + 1;
      if (failures >= MAX_LOGIN_ATTEMPTS) {
        this.loginAttempts.set(trackerKey, {
          failures,
          firstFailureAt: prev.firstFailureAt,
          bannedUntil: now + LOGIN_BAN_MS,
        });
        throwV2Error(
          HttpStatus.TOO_MANY_REQUESTS,
          `Bạn đã nhập sai thông tin ${MAX_LOGIN_ATTEMPTS} lần liên tiếp. Vui lòng đợi 60 giây rồi thử lại.`,
          {
            code: 'LOGIN_TEMP_BANNED',
            field: 'password',
            retryAfterSeconds: 60,
          },
        );
      }
      this.loginAttempts.set(trackerKey, {
        failures,
        firstFailureAt: prev.firstFailureAt,
        bannedUntil: 0,
      });
      const remaining = MAX_LOGIN_ATTEMPTS - failures;
      const hint =
        remaining <= 2
          ? ` (Còn ${remaining} lần thử trước khi tạm khóa 60 giây.)`
          : ' (Lưu ý kiểm tra chữ hoa/thường hoặc phím Caps Lock.)';
      throwV2Error(
        HttpStatus.UNAUTHORIZED,
        `Email hoặc mật khẩu chưa chính xác.${hint}`,
        {
          code: 'INVALID_CREDENTIALS',
          field: 'password',
          remainingAttempts: remaining,
        },
      );
    }

    this.loginAttempts.delete(trackerKey);

    if (!row.email_verified_at) {
      throwV2Error(
        HttpStatus.FORBIDDEN,
        'Email của bạn chưa được xác thực. Vui lòng nhập mã OTP 6 số để kích hoạt tài khoản.',
        { code: 'EMAIL_NOT_VERIFIED', field: 'otp', email },
      );
    }

    const user = await this.loadUserById(row.id);
    if (!user) {
      throwV2Error(HttpStatus.UNAUTHORIZED, 'Không tìm thấy hồ sơ người dùng.', {
        code: 'USER_NOT_FOUND',
      });
    }

    return {
      session: this.issueSession(user),
      families: await this.listUserFamilies(user.id),
    };
  }

  async forgotPassword(dto: V2ForgotPasswordDto) {
    const email = dto.email?.trim().toLowerCase() ?? '';
    if (!email || !EMAIL_RE.test(email)) {
      throwV2Error(
        HttpStatus.BAD_REQUEST,
        'Vui lòng nhập địa chỉ email đã đăng ký tài khoản.',
        { code: 'INVALID_EMAIL', field: 'email' },
      );
    }
    const existing = (
      await this.db.query<{ id: string; full_name: string }>(
        'SELECT id, full_name FROM public.user_profiles WHERE lower(email) = $1',
        [email],
      )
    ).rows[0];

    if (!existing) {
      throwV2Error(
        HttpStatus.NOT_FOUND,
        'Không tìm thấy tài khoản nào gắn với email này. Bạn có thể đăng ký tài khoản mới miễn phí.',
        { code: 'EMAIL_NOT_FOUND', field: 'email' },
      );
    }

    const otp = await this.createOtpCode(email, 'reset_password');
    const mailRes = await this.mail.sendOtpEmail({
      to: email,
      fullName: existing.full_name,
      otp,
      purpose: 'reset_password',
    });
    return {
      ok: true,
      email,
      email_sent: mailRes.sent,
      expires_in_seconds: 600,
      ...(!mailRes.sent && this.isLocalPreviewMode() ? { dev_otp_preview: otp } : {}),
    };
  }

  async resetPassword(dto: V2ResetPasswordDto) {
    const email = dto.email?.trim().toLowerCase() ?? '';
    const otp = dto.otp?.trim() ?? '';
    const password = dto.password ?? '';
    const confirm = dto.confirm_password ?? '';

    if (!email || !EMAIL_RE.test(email)) {
      throwV2Error(HttpStatus.BAD_REQUEST, 'Email không hợp lệ.', {
        code: 'INVALID_EMAIL',
        field: 'email',
      });
    }
    if (!/^\d{6}$/.test(otp)) {
      throwV2Error(HttpStatus.BAD_REQUEST, 'Mã OTP đặt lại mật khẩu gồm 6 chữ số.', {
        code: 'INVALID_OTP_FORMAT',
        field: 'otp',
      });
    }
    this.validatePasswordStrength(password, 'password');
    if (password !== confirm) {
      throwV2Error(
        HttpStatus.BAD_REQUEST,
        'Mật khẩu xác nhận không khớp với mật khẩu mới.',
        { code: 'PASSWORD_MISMATCH', field: 'confirm_password' },
      );
    }

    const codeHash = this.hashOtp(email, otp);
    const match = await this.db.query<{ id: string }>(
      `SELECT id FROM private.local_otp_codes
       WHERE lower(email) = $1 AND purpose = 'reset_password' AND code_hash = $2
         AND used_at IS NULL AND expires_at > now()
       ORDER BY created_at DESC LIMIT 1`,
      [email, codeHash],
    );
    if (!match.rows[0]) {
      throwV2Error(
        HttpStatus.BAD_REQUEST,
        'Mã OTP không đúng hoặc đã hết hạn. Vui lòng kiểm tra lại.',
        { code: 'INVALID_OR_EXPIRED_OTP', field: 'otp' },
      );
    }

    const userRow = (
      await this.db.query<{ id: string }>(
        'SELECT id FROM public.user_profiles WHERE lower(email) = $1',
        [email],
      )
    ).rows[0];
    if (!userRow) {
      throwV2Error(HttpStatus.NOT_FOUND, 'Tài khoản không tồn tại.', {
        code: 'USER_NOT_FOUND',
        field: 'email',
      });
    }

    await this.db.query('UPDATE private.local_otp_codes SET used_at = now() WHERE id = $1', [
      match.rows[0].id,
    ]);
    await this.db.query(
      `UPDATE private.local_auth_credentials
       SET password_hash = $1, must_change_password = false, updated_at = now()
       WHERE user_id = $2`,
      [hashPasswordLocal(password), userRow.id],
    );
    await this.db.query(
      'UPDATE public.user_profiles SET email_verified_at = COALESCE(email_verified_at, now()), updated_at = now() WHERE id = $1',
      [userRow.id],
    );

    const user = await this.loadUserById(userRow.id);
    if (!user) {
      throwV2Error(HttpStatus.NOT_FOUND, 'Không tìm thấy tài khoản.', {
        code: 'USER_NOT_FOUND',
      });
    }
    return {
      session: this.issueSession(user),
      families: await this.listUserFamilies(user.id),
    };
  }

  async changePassword(ctx: V2AuthContext, dto: V2ChangePasswordDto) {
    const password = dto.password ?? '';
    const confirm = dto.confirm_password ?? '';
    const currentPassword = dto.current_password ?? '';

    if (!ctx.user.must_change_password) {
      if (!currentPassword) {
        throwV2Error(
          HttpStatus.BAD_REQUEST,
          'Vui lòng nhập mật khẩu hiện tại để xác nhận.',
          { code: 'CURRENT_PASSWORD_REQUIRED', field: 'current_password' },
        );
      }
      const cred = (
        await this.db.query<{ password_hash: string }>(
          'SELECT password_hash FROM private.local_auth_credentials WHERE user_id = $1',
          [ctx.user.id],
        )
      ).rows[0];
      if (!cred || !verifyPasswordLocal(currentPassword, cred.password_hash)) {
        throwV2Error(
          HttpStatus.BAD_REQUEST,
          'Mật khẩu hiện tại chưa chính xác.',
          { code: 'WRONG_CURRENT_PASSWORD', field: 'current_password' },
        );
      }
    }

    this.validatePasswordStrength(password, 'password');
    if (password !== confirm) {
      throwV2Error(
        HttpStatus.BAD_REQUEST,
        'Mật khẩu xác nhận không khớp với mật khẩu mới.',
        { code: 'PASSWORD_MISMATCH', field: 'confirm_password' },
      );
    }

    await this.db.query(
      `INSERT INTO private.revoked_sessions (session_id, user_id, expires_at)
       VALUES ($1, $2, to_timestamp($3)) ON CONFLICT (session_id) DO NOTHING`,
      [ctx.sessionId, ctx.user.id, ctx.exp],
    );
    await this.db.query(
      `UPDATE private.local_auth_credentials
       SET password_hash = $1, must_change_password = false, updated_at = now()
       WHERE user_id = $2`,
      [hashPasswordLocal(password), ctx.user.id],
    );

    const updated = await this.loadUserById(ctx.user.id);
    if (!updated) {
      throwV2Error(HttpStatus.NOT_FOUND, 'Không tìm thấy tài khoản.', {
        code: 'USER_NOT_FOUND',
      });
    }
    return {
      session: this.issueSession(updated),
      families: await this.listUserFamilies(updated.id),
    };
  }

  async verifyAccessToken(token: string): Promise<V2AuthContext> {
    if (!token) {
      throwV2Error(
        HttpStatus.UNAUTHORIZED,
        'Vui lòng đăng nhập để tiếp tục.',
        { code: 'MISSING_TOKEN' },
      );
    }
    const payload = this.verifyJwt(token, 'access');
    const revoked = (
      await this.db.query<{ session_id: string }>(
        'SELECT session_id FROM private.revoked_sessions WHERE session_id = $1 AND expires_at > now()',
        [payload.session_id],
      )
    ).rows[0];
    if (revoked) {
      throwV2Error(
        HttpStatus.UNAUTHORIZED,
        'Phiên đăng nhập đã kết thúc hoặc bị thu hồi. Vui lòng đăng nhập lại.',
        { code: 'SESSION_REVOKED' },
      );
    }

    const user = await this.loadUserById(payload.sub);
    if (!user) {
      throwV2Error(HttpStatus.UNAUTHORIZED, 'Tài khoản không tồn tại.', {
        code: 'USER_NOT_FOUND',
      });
    }

    return { user, sessionId: payload.session_id, exp: payload.exp };
  }

  async refresh(refreshToken: string) {
    if (!refreshToken?.trim()) {
      throwV2Error(HttpStatus.BAD_REQUEST, 'Thiếu mã làm mới phiên.', {
        code: 'MISSING_REFRESH_TOKEN',
      });
    }
    const payload = this.verifyJwt(refreshToken.trim(), 'refresh');
    const revoked = (
      await this.db.query<{ session_id: string }>(
        'SELECT session_id FROM private.revoked_sessions WHERE session_id = $1 AND expires_at > now()',
        [payload.session_id],
      )
    ).rows[0];
    if (revoked) {
      throwV2Error(
        HttpStatus.UNAUTHORIZED,
        'Phiên đăng nhập đã bị thu hồi. Vui lòng đăng nhập lại.',
        { code: 'SESSION_REVOKED' },
      );
    }
    const user = await this.loadUserById(payload.sub);
    if (!user) {
      throwV2Error(HttpStatus.UNAUTHORIZED, 'Tài khoản không tồn tại.', {
        code: 'USER_NOT_FOUND',
      });
    }
    return {
      session: this.issueSession(user),
      families: await this.listUserFamilies(user.id),
    };
  }

  async me(ctx: V2AuthContext) {
    return {
      user: ctx.user,
      families: await this.listUserFamilies(ctx.user.id),
    };
  }

  async updateProfile(ctx: V2AuthContext, dto: V2UpdateProfileDto) {
    const fullName = dto.full_name?.trim();
    if (fullName !== undefined && (fullName.length < 2 || fullName.length > 120)) {
      throwV2Error(
        HttpStatus.BAD_REQUEST,
        'Họ và tên cần từ 2 đến 120 ký tự.',
        { code: 'INVALID_FULL_NAME', field: 'full_name' },
      );
    }

    let normalizedPhone: string | null | undefined = undefined;
    if (dto.phone !== undefined) {
      const rawPhone = (dto.phone ?? '').replace(/[\s.-]+/g, '').trim();
      if (!rawPhone) {
        normalizedPhone = null;
      } else {
        const vnPhone = rawPhone.startsWith('+84') ? `0${rawPhone.slice(3)}` : rawPhone;
        if (!/^0(3|5|7|8|9)\d{8}$/.test(vnPhone)) {
          throwV2Error(
            HttpStatus.BAD_REQUEST,
            'Số điện thoại Việt Nam không hợp lệ (gồm 10 chữ số, ví dụ: 0901234567).',
            { code: 'INVALID_PHONE', field: 'phone' },
          );
        }
        normalizedPhone = vnPhone;
      }
    }

    await this.db.query(
      `UPDATE public.user_profiles
       SET full_name = COALESCE($2, full_name),
           phone = CASE WHEN $3::boolean THEN $4 ELSE phone END,
           avatar_path = CASE WHEN $5::boolean THEN $6 ELSE avatar_path END,
           updated_at = now()
       WHERE id = $1`,
      [
        ctx.user.id,
        fullName ?? null,
        dto.phone !== undefined,
        normalizedPhone ?? null,
        dto.avatar_path !== undefined,
        dto.avatar_path || null,
      ],
    );

    const updated = await this.loadUserById(ctx.user.id);
    return { user: updated };
  }

  async logout(ctx: V2AuthContext) {
    await this.db.query(
      `INSERT INTO private.revoked_sessions (session_id, user_id, expires_at)
       VALUES ($1, $2, to_timestamp($3)) ON CONFLICT (session_id) DO NOTHING`,
      [ctx.sessionId, ctx.user.id, ctx.exp],
    );
    return { ok: true };
  }
}
