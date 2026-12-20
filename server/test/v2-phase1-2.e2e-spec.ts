import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';

describe('Hương Hỏa v2 — Phase 1 & Phase 2 (Local DB Preview)', () => {
  let app: INestApplication;
  let ownerToken = '';
  let newFamilyId = '';
  let orderToken = '';

  beforeAll(async () => {
    process.env.THROTTLE_DISABLED = 'true';
    process.env.LOCAL_DB_DIR = 'memory';
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    delete process.env.THROTTLE_DISABLED;
    await app?.close();
  });

  it('supports seeded demo owner login and rejects brute-force with Vietnamese countdown', async () => {
    // 5 wrong attempts trigger temporary 60s ban with retryAfterSeconds + field=password
    for (let i = 1; i <= 4; i++) {
      const fail = await request(app.getHttpServer())
        .post('/api/v2/auth/login')
        .send({ email: 'truongho@huonghoa.local', password: 'WrongPassword1' })
        .expect(401);
      expect(fail.body.field).toBe('password');
      expect(fail.body.code).toBe('INVALID_CREDENTIALS');
    }

    const banned = await request(app.getHttpServer())
      .post('/api/v2/auth/login')
      .send({ email: 'truongho@huonghoa.local', password: 'WrongPassword1' })
      .expect(429);
    expect(banned.body.code).toBe('LOGIN_TEMP_BANNED');
    expect(banned.body.retryAfterSeconds).toBe(60);
    expect(banned.body.message).toContain('60 giây');
  });

  it('runs full self-signup -> OTP verification -> 60s onboarding -> billing upgrade -> add-on seats', async () => {
    const email = 'tan.user@huonghoa.local';

    // Invalid password highlights password field
    const weakRes = await request(app.getHttpServer())
      .post('/api/v2/auth/signup')
      .send({
        full_name: 'Nguyễn Văn Tân',
        email,
        password: 'short',
        confirm_password: 'short',
      })
      .expect(400);
    expect(weakRes.body.field).toBe('password');

    // Valid signup issues dev OTP
    const signupRes = await request(app.getHttpServer())
      .post('/api/v2/auth/signup')
      .send({
        full_name: 'Nguyễn Văn Tân',
        email,
        password: 'MatKhau@123',
        confirm_password: 'MatKhau@123',
      })
      .expect(201);
    expect(signupRes.body.requires_verification).toBe(true);
    expect(signupRes.body.dev_otp_preview).toMatch(/^\d{6}$/);

    // Verify OTP
    const verifyRes = await request(app.getHttpServer())
      .post('/api/v2/auth/verify-otp')
      .send({ email, otp: signupRes.body.dev_otp_preview })
      .expect(201);
    ownerToken = verifyRes.body.session.access_token;
    expect(ownerToken).toBeTruthy();

    // Duplicate email rejected with 409 + field=email
    const dupRes = await request(app.getHttpServer())
      .post('/api/v2/auth/signup')
      .send({
        full_name: 'Nguyễn Văn Tân',
        email,
        password: 'MatKhau@123',
        confirm_password: 'MatKhau@123',
      })
      .expect(409);
    expect(dupRes.body.field).toBe('email');

    // 60s Onboarding: create FREE family + 1st ancestor memorial preview
    const createFamRes = await request(app.getHttpServer())
      .post('/api/v2/families')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        name: 'Chi 1 Họ Nguyễn · Cần Thơ',
        lineage_name: 'Nguyễn',
        hometown: 'Cần Thơ',
        region_dialect: 'south',
        first_ancestor: {
          full_name: 'Nguyễn Văn Tổ',
          honorific: 'Ông Sơ',
          gender: 'male',
          death_lunar_day: 30,
          death_lunar_month: 6,
          death_lunar_year: 1980,
        },
      })
      .expect(201);

    newFamilyId = createFamRes.body.family.id;
    expect(createFamRes.body.first_memorial_preview).toBeTruthy();
    expect(createFamRes.body.first_memorial_preview.eve_date).toBeTruthy();

    // Cannot create 2nd FREE family
    const secondFree = await request(app.getHttpServer())
      .post('/api/v2/families')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ name: 'Gia đình thứ 2' })
      .expect(403);
    expect(secondFree.body.code).toBe('FREE_FAMILY_LIMIT');

    // Upgrade FREE -> FAMILY_PRO
    const previewRes = await request(app.getHttpServer())
      .post(`/api/v2/billing/families/${newFamilyId}/preview-upgrade`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ order_type: 'upgrade', target_plan_code: 'FAMILY_PRO' })
      .expect(201);
    expect(previewRes.body.total_vnd).toBe(149000);

    const orderRes = await request(app.getHttpServer())
      .post(`/api/v2/billing/families/${newFamilyId}/orders`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        order_type: 'upgrade',
        target_plan_code: 'FAMILY_PRO',
        idempotency_key: 'e2e-upgrade-key-001',
      })
      .expect(201);
    orderToken = orderRes.body.public_token;
    expect(orderRes.body.status).toBe('pending');
    expect(orderRes.body.share_pay_path).toContain(orderToken);

    // Public Pay-for-me polling endpoint returns non-PII status
    const publicPoll = await request(app.getHttpServer())
      .get(`/api/v2/billing/orders/by-token/${orderToken}`)
      .expect(200);
    expect(publicPoll.body.family_name).toBe('Chi 1 Họ Nguyễn · Cần Thơ');
    expect(publicPoll.body.status).toBe('pending');

    // Sandbox confirm activates FAMILY_PRO (25 seats)
    const paidRes = await request(app.getHttpServer())
      .post(`/api/v2/billing/orders/by-token/${orderToken}/sandbox-confirm`)
      .expect(201);
    expect(paidRes.body.status).toBe('paid');

    // Add-on seat pack +10 -> effective_seat_limit = 35
    const addonOrder = await request(app.getHttpServer())
      .post(`/api/v2/billing/families/${newFamilyId}/orders`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        order_type: 'addon_seat',
        addon_code: 'SEAT_PACK_10',
        quantity: 1,
        idempotency_key: 'e2e-addon-key-001',
      })
      .expect(201);
    await request(app.getHttpServer())
      .post(`/api/v2/billing/orders/by-token/${addonOrder.body.public_token}/sandbox-confirm`)
      .expect(201);

    const billingRes = await request(app.getHttpServer())
      .get(`/api/v2/billing/families/${newFamilyId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect(billingRes.body.entitlements.plan_code).toBe('FAMILY_PRO');
    expect(billingRes.body.entitlements.effective_seat_limit).toBe(35);

    // Proration preview upgrading FAMILY_PRO -> CLAN_PRO (< 399,000 due to remaining credit)
    const clanPreview = await request(app.getHttpServer())
      .post(`/api/v2/billing/families/${newFamilyId}/preview-upgrade`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ order_type: 'upgrade', target_plan_code: 'CLAN_PRO' })
      .expect(201);
    expect(clanPreview.body.proration_credit_vnd).toBeGreaterThan(0);
    expect(clanPreview.body.total_vnd).toBeLessThan(399000);
  });

  it('supports forgot password -> reset password -> logout session revocation', async () => {
    const forgot = await request(app.getHttpServer())
      .post('/api/v2/auth/forgot-password')
      .send({ email: 'conchau@huonghoa.local' })
      .expect(201);
    expect(forgot.body.dev_otp_preview).toMatch(/^\d{6}$/);

    const reset = await request(app.getHttpServer())
      .post('/api/v2/auth/reset-password')
      .send({
        email: 'conchau@huonghoa.local',
        otp: forgot.body.dev_otp_preview,
        password: 'NewPass@2026',
        confirm_password: 'NewPass@2026',
      })
      .expect(201);

    const token = reset.body.session.access_token;
    await request(app.getHttpServer())
      .post('/api/v2/auth/logout')
      .set('Authorization', `Bearer ${token}`)
      .expect(201);

    // Revoked session cannot access /me or change-password
    const afterLogout = await request(app.getHttpServer())
      .get('/api/v2/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(401);
    expect(afterLogout.body.code).toBe('SESSION_REVOKED');
  });
});
