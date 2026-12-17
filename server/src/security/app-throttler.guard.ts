import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Guard giới hạn tần suất đa tầng: dùng IP thật qua Express `trust proxy = 1`,
 * khóa kép theo `ip:login:email` ở `/api/auth/login` và theo `family:<id>` ở `POST /api/accounts`.
 */
@Injectable()
export class AppThrottlerGuard extends ThrottlerGuard {
  protected override async getTracker(req: Record<string, any>): Promise<string> {
    const ip =
      typeof req.ip === 'string' && req.ip
        ? req.ip
        : req.socket?.remoteAddress || 'unknown';
    const path = String(req.originalUrl ?? req.url ?? req.path ?? '')
      .split('?')[0]
      .replace(/\/+$/, '');
    const method = String(req.method ?? '').toUpperCase();

    if (method === 'POST' && path === '/api/auth/login') {
      const email =
        typeof req.body?.email === 'string'
          ? req.body.email.trim().toLowerCase()
          : '';
      return email ? `${ip}:login:${email}` : ip;
    }

    if (method === 'POST' && path === '/api/accounts') {
      const authHeader =
        typeof req.headers?.authorization === 'string'
          ? req.headers.authorization.trim()
          : '';
      const familyId =
        typeof req.headers?.['x-family-id'] === 'string'
          ? req.headers['x-family-id'].trim().toLowerCase()
          : '';
      if (authHeader && UUID_REGEX.test(familyId)) {
        return `family:${familyId}`;
      }
    }

    return ip;
  }
}
