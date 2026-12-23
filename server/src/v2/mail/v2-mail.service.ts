import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import nodemailer from 'nodemailer';
import { Resend } from 'resend';
import { throwV2Error } from '../common/v2-errors.js';

export interface MailSendResult {
  sent: boolean;
  provider: 'smtp' | 'resend' | 'console';
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function wrapEmailLayout(title: string, bodyHtml: string): string {
  return `<!doctype html>
<html lang="vi">
<head><meta charset="utf-8" /><title>${escapeHtml(title)}</title></head>
<body style="margin:0;padding:24px;background:#f7f0df;font-family:Arial,'Helvetica Neue',sans-serif;color:#24331b;">
  <div style="max-width:560px;margin:0 auto;background:#fffaf0;border:1px solid #d9caa8;border-radius:14px;overflow:hidden;">
    <div style="padding:20px 28px;border-bottom:1px solid #e5d8b8;background:#fbf5e7;">
      <strong style="font-family:Georgia,serif;font-size:24px;color:#344b24;">Hương Hỏa</strong>
      <span style="margin-left:10px;font-size:11px;letter-spacing:2px;color:#a8894e;">GÌN GIỮ NẾP NHÀ VIỆT</span>
    </div>
    <div style="padding:28px;">
      ${bodyHtml}
    </div>
    <div style="padding:16px 28px;background:#f3ebd7;font-size:12px;color:#5b6650;">
      Email tự động từ hệ thống Hương Hỏa. Vui lòng không trả lời trực tiếp thư này.
    </div>
  </div>
</body>
</html>`;
}

@Injectable()
export class V2MailService {
  private readonly logger = new Logger(V2MailService.name);

  private getApiKey(): string {
    const raw = process.env.RESEND_API_KEY?.trim() ?? '';
    if (!raw || raw === 'YOUR_RESEND_API_KEY' || raw === 're_xxxxxxxxx') return '';
    return raw;
  }

  private getFromAddress(): string {
    return process.env.MAIL_FROM?.trim() || 'Hương Hỏa <onboarding@resend.dev>';
  }

  getPublicAppUrl(): string {
    return (
      process.env.APP_URL?.trim().replace(/\/$/, '') ||
      process.env.CLIENT_ORIGIN?.trim().replace(/\/$/, '') ||
      'http://localhost:5173'
    );
  }

  private getSmtpConfig() {
    const user = process.env.SMTP_USER?.trim() ?? '';
    const pass = (process.env.SMTP_PASS?.trim() ?? '').replace(/\s+/g, '');
    if (!user || !pass) return null;
    const host = process.env.SMTP_HOST?.trim() || 'smtp.gmail.com';
    const port = Number(process.env.SMTP_PORT) || 465;
    return { user, pass, host, port, secure: port === 465 };
  }

  isConfigured(): boolean {
    return (
      (Boolean(this.getSmtpConfig()) || Boolean(this.getApiKey())) &&
      process.env.NODE_ENV !== 'test'
    );
  }

  private async send(params: {
    to: string;
    subject: string;
    html: string;
    consoleSummary: string;
  }): Promise<MailSendResult> {
    if (process.env.NODE_ENV === 'test') {
      return { sent: false, provider: 'console' };
    }

    // 1. Ưu tiên Gmail / SMTP (gửi được tới mọi email, không bị khóa sandbox)
    const smtp = this.getSmtpConfig();
    if (smtp) {
      try {
        const transporter = nodemailer.createTransport({
          host: smtp.host,
          port: smtp.port,
          secure: smtp.secure,
          auth: { user: smtp.user, pass: smtp.pass },
        });
        await transporter.sendMail({
          from: `Hương Hỏa <${smtp.user}>`,
          to: params.to,
          subject: params.subject,
          html: params.html,
        });
        return { sent: true, provider: 'smtp' };
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        this.logger.error(`SMTP error sending to ${params.to}: ${msg}`);
        this.logger.warn(`[SMTP Fallback] ${params.consoleSummary}`);
        return { sent: false, provider: 'console' };
      }
    }

    // 2. Fallback sang Resend nếu có API key
    const apiKey = this.getApiKey();
    if (!apiKey) {
      this.logger.log(`[Mail Fallback] ${params.consoleSummary}`);
      return { sent: false, provider: 'console' };
    }

    const resend = new Resend(apiKey);
    const { error } = await resend.emails.send({
      from: this.getFromAddress(),
      to: [params.to],
      subject: params.subject,
      html: params.html,
    });

    if (error) {
      this.logger.error(`Resend error sending to ${params.to}: ${error.message}`);
      const msg = error.message?.toLowerCase() ?? '';
      if (msg.includes('only send testing emails') || msg.includes('verify a domain')) {
        this.logger.warn(
          `[Resend Sandbox] Chỉ gửi được tới email chủ tài khoản Resend. Fallback console: ${params.consoleSummary}`,
        );
        return { sent: false, provider: 'console' };
      }
      throwV2Error(
        HttpStatus.BAD_GATEWAY,
        'Không thể gửi email xác thực lúc này. Vui lòng kiểm tra cấu hình RESEND_API_KEY hoặc thử lại sau.',
        { code: 'MAIL_SEND_FAILED' },
      );
    }

    return { sent: true, provider: 'resend' };
  }

  async sendOtpEmail(params: {
    to: string;
    fullName?: string;
    otp: string;
    purpose: 'signup' | 'reset_password';
  }): Promise<MailSendResult> {
    const isReset = params.purpose === 'reset_password';
    const subject = isReset
      ? `Mã khôi phục mật khẩu Hương Hỏa: ${params.otp}`
      : `Mã xác thực đăng ký Hương Hỏa: ${params.otp}`;
    const greeting = params.fullName ? `Chào ${escapeHtml(params.fullName)},` : 'Xin chào,';
    const heading = isReset ? 'Khôi phục mật khẩu tài khoản' : 'Xác thực địa chỉ email của bạn';
    const intro = isReset
      ? 'Bạn vừa yêu cầu đặt lại mật khẩu cho tài khoản Hương Hỏa. Vui lòng nhập mã OTP 6 chữ số dưới đây:'
      : 'Cảm ơn bạn đã đăng ký Hương Hỏa. Vui lòng nhập mã OTP 6 chữ số dưới đây để hoàn tất xác thực email:';

    const html = wrapEmailLayout(
      subject,
      `<h2 style="margin:0 0 12px;font-family:Georgia,serif;font-weight:500;color:#24331b;">${heading}</h2>
       <p style="margin:0 0 14px;line-height:1.6;">${greeting}</p>
       <p style="margin:0 0 20px;line-height:1.6;">${intro}</p>
       <div style="margin:20px 0;padding:16px;border-radius:10px;background:#fbf5e7;border:1px dashed #a8894e;text-align:center;">
         <span style="font-size:32px;font-weight:700;letter-spacing:8px;color:#344b24;">${escapeHtml(params.otp)}</span>
       </div>
       <p style="margin:0;font-size:13.5px;color:#5b6650;line-height:1.5;">
         Mã có hiệu lực trong <strong>10 phút</strong>. Nếu bạn không thực hiện yêu cầu này, hãy bỏ qua email.
       </p>`,
    );

    return this.send({
      to: params.to,
      subject,
      html,
      consoleSummary: `OTP(${params.purpose}) -> ${params.to}: ${params.otp}`,
    });
  }

  async sendFamilyInviteEmail(params: {
    to: string;
    familyName: string;
    inviterName: string;
    inviteUrl: string;
    code: string;
    roleLabel: string;
  }): Promise<MailSendResult> {
    const subject = `Lời mời tham gia gia phả ${params.familyName} trên Hương Hỏa`;
    const html = wrapEmailLayout(
      subject,
      `<h2 style="margin:0 0 12px;font-family:Georgia,serif;font-weight:500;color:#24331b;">Lời mời kết nối gia phả</h2>
       <p style="margin:0 0 14px;line-height:1.6;">
         <strong>${escapeHtml(params.inviterName)}</strong> vừa mời bạn tham gia gia phả
         <strong>${escapeHtml(params.familyName)}</strong> với vai trò <strong>${escapeHtml(params.roleLabel)}</strong>.
       </p>
       <p style="margin:0 0 22px;line-height:1.6;">
         Nếu bạn đồng ý tham gia, hãy nhấn vào nút bên dưới để đăng nhập hoặc tạo tài khoản và kết nối ngay:
       </p>
       <p style="margin:0 0 24px;text-align:center;">
         <a href="${escapeHtml(params.inviteUrl)}"
            style="display:inline-block;padding:14px 28px;border-radius:10px;background:#344b24;color:#fff9e9;text-decoration:none;font-weight:600;font-size:15px;">
           Đồng ý tham gia gia phả →
         </a>
       </p>
       <p style="margin:0;font-size:13px;color:#5b6650;line-height:1.5;">
         Hoặc nhập mã mời <strong>${escapeHtml(params.code)}</strong> tại mục Không gian gia phả (có hiệu lực trong 7 ngày).
       </p>`,
    );

    return this.send({
      to: params.to,
      subject,
      html,
      consoleSummary: `INVITE -> ${params.to} | code=${params.code} | url=${params.inviteUrl}`,
    });
  }

  async sendMemorialReminderEmail(params: {
    to: string;
    recipientName: string;
    familyName: string;
    eventTitle: string;
    daysBefore: 7 | 3 | 1;
    mainSolarDate: string;
    eveSolarDate: string;
    lunarLabel: string;
    mainTime: string;
    locationName?: string | null;
    eventUrl: string;
  }): Promise<MailSendResult> {
    const stageHeadline =
      params.daysBefore === 1
        ? 'Ngày mai là Chính giỗ'
        : `Còn ${params.daysBefore} ngày nữa đến Chính giỗ`;
    const subject = `[Hương Hỏa] ${stageHeadline}: ${params.eventTitle} (${params.familyName})`;
    const greeting = params.recipientName.trim()
      ? `Chào ${escapeHtml(params.recipientName.trim())},`
      : 'Xin chào,';
    const locationLine = params.locationName?.trim()
      ? `<p style="margin:6px 0 0;line-height:1.5;"><strong>Địa điểm:</strong> ${escapeHtml(params.locationName.trim())}</p>`
      : '';

    const html = wrapEmailLayout(
      subject,
      `<h2 style="margin:0 0 12px;font-family:Georgia,serif;font-weight:500;color:#24331b;">${escapeHtml(stageHeadline)}</h2>
       <p style="margin:0 0 12px;line-height:1.6;">${greeting}</p>
       <p style="margin:0 0 16px;line-height:1.6;">
         Gia phả <strong>${escapeHtml(params.familyName)}</strong> xin nhắc bạn về dịp giỗ sắp tới:
       </p>
       <div style="margin:16px 0 22px;padding:16px 20px;border-radius:10px;background:#fbf5e7;border:1px solid #d9caa8;">
         <p style="margin:0 0 8px;font-size:17px;font-weight:700;color:#344b24;">${escapeHtml(params.eventTitle)}</p>
         <p style="margin:4px 0;line-height:1.5;"><strong>Âm lịch:</strong> ${escapeHtml(params.lunarLabel)}</p>
         <p style="margin:4px 0;line-height:1.5;"><strong>Tiên thường:</strong> ${escapeHtml(params.eveSolarDate)}</p>
         <p style="margin:4px 0;line-height:1.5;"><strong>Chính giỗ:</strong> ${escapeHtml(params.mainSolarDate)} lúc ${escapeHtml(params.mainTime)}</p>
         ${locationLine}
       </div>
       <p style="margin:0 0 22px;text-align:center;">
         <a href="${escapeHtml(params.eventUrl)}"
            style="display:inline-block;padding:13px 26px;border-radius:10px;background:#344b24;color:#fff9e9;text-decoration:none;font-weight:600;font-size:15px;">
           Xem kế hoạch chuẩn bị lễ →
         </a>
       </p>
       <p style="margin:0;font-size:12.5px;color:#5b6650;line-height:1.5;">
         Bạn có thể bật/tắt email nhắc lịch giỗ tại biểu tượng chuông thông báo sau khi đăng nhập.
       </p>`,
    );

    return this.send({
      to: params.to,
      subject,
      html,
      consoleSummary: `REMINDER(${params.daysBefore}d) -> ${params.to} | family=${params.familyName} | event=${params.eventTitle} (${params.mainSolarDate})`,
    });
  }
}
