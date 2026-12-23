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

  it('allows regular member to list families and access workspace, supports paid 2nd family creation and smart join-code extraction', async () => {
    // 1. Member logs in (password was updated to NewPass@2026 in previous test)
    const memberLogin = await request(app.getHttpServer())
      .post('/api/v2/auth/login')
      .send({ email: 'conchau@huonghoa.local', password: 'NewPass@2026' })
      .expect(201);
    const memberToken = memberLogin.body.session.access_token;

    const myFamilies = await request(app.getHttpServer())
      .get('/api/v2/families')
      .set('Authorization', `Bearer ${memberToken}`)
      .expect(200);
    expect(myFamilies.body.length).toBeGreaterThanOrEqual(1);
    const demoFamilyId = myFamilies.body[0].id;

    // Member selects family via workspace bridge
    const wsSession = await request(app.getHttpServer())
      .get('/api/v2/workspace/auth/session')
      .set('Authorization', `Bearer ${memberToken}`)
      .set('x-family-id', demoFamilyId)
      .expect(200);
    expect(wsSession.body.user.role).toBe('Member');
    expect(wsSession.body.user.family_owner_id).toBe(demoFamilyId);

    const wsMemorials = await request(app.getHttpServer())
      .get('/api/v2/workspace/family/memorials?years=2026')
      .set('Authorization', `Bearer ${memberToken}`)
      .set('x-family-id', demoFamilyId)
      .expect(200);
    expect(Array.isArray(wsMemorials.body.members)).toBe(true);
    expect(wsMemorials.body.members.length).toBeGreaterThan(0);

    // 2. Member creates 1 FREE family, then creates 2nd family with paid target plan FAMILY_PRO
    await request(app.getHttpServer())
      .post('/api/v2/families')
      .set('Authorization', `Bearer ${memberToken}`)
      .send({ name: 'Chi 3 Họ Đoàn (Miễn phí)', region_dialect: 'south', initial_plan_code: 'FREE' })
      .expect(201);

    // 2nd FREE family should be blocked
    await request(app.getHttpServer())
      .post('/api/v2/families')
      .set('Authorization', `Bearer ${memberToken}`)
      .send({ name: 'Chi 4 Họ Đoàn (Miễn phí)', region_dialect: 'south', initial_plan_code: 'FREE' })
      .expect(403);

    // 2nd family with paid target plan FAMILY_PRO should succeed
    const paidFam = await request(app.getHttpServer())
      .post('/api/v2/families')
      .set('Authorization', `Bearer ${memberToken}`)
      .send({ name: 'Chi 4 Họ Đoàn (Gia Tộc)', region_dialect: 'south', initial_plan_code: 'FAMILY_PRO' })
      .expect(201);
    expect(paidFam.body.family.id).toBeTruthy();

    // 3. Smart join-code extraction from pasted Zalo message
    const inv = await request(app.getHttpServer())
      .post(`/api/v2/families/${paidFam.body.family.id}/invitations`)
      .set('Authorization', `Bearer ${memberToken}`)
      .send({ invite_type: 'join_code', role: 'member' })
      .expect(201);
    const code = inv.body.join_code;

    const joinRes = await request(app.getHttpServer())
      .post('/api/v2/families/join')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ code: `Mời bạn tham gia gia phả Chi 4 trên Hương Hỏa (http://localhost:5173). Mã mời: ${code}` })
      .expect(201);
    expect(joinRes.body.joined).toBe(true);

    // 4. Email invitation link preview + acceptance
    const emailInvite = await request(app.getHttpServer())
      .post(`/api/v2/families/${paidFam.body.family.id}/invitations`)
      .set('Authorization', `Bearer ${memberToken}`)
      .send({ invite_type: 'email_link', email: 'nguoi.moi@huonghoa.local', role: 'member' })
      .expect(201);
    expect(emailInvite.body.invite_url).toContain('/invite?code=');
    const previewRes = await request(app.getHttpServer())
      .get(`/api/v2/families/invitations/preview?code=${encodeURIComponent(emailInvite.body.join_code)}`)
      .expect(200);
    expect(previewRes.body.family_name).toBe('Chi 4 Họ Đoàn (Gia Tộc)');

    // 5. Payment-first create family flow: hidden until paid, then appears with paid plan active
    const newFamCheckout = await request(app.getHttpServer())
      .post('/api/v2/billing/checkout-new-family')
      .set('Authorization', `Bearer ${memberToken}`)
      .send({
        name: 'Chi 5 Họ Đoàn · Trà Vinh',
        region_dialect: 'south',
        target_plan_code: 'FAMILY_PRO',
        idempotency_key: 'e2e-newfam-paid-001',
      })
      .expect(201);
    expect(newFamCheckout.body.status).toBe('pending');
    expect(newFamCheckout.body.qr_code).toContain('data:image/svg+xml');
    const pendingFamilyId = newFamCheckout.body.family_id;

    // Before payment: hidden from /api/v2/families
    const beforePaidList = await request(app.getHttpServer())
      .get('/api/v2/families')
      .set('Authorization', `Bearer ${memberToken}`)
      .expect(200);
    expect(beforePaidList.body.some((f: { id: string }) => f.id === pendingFamilyId)).toBe(false);

    // Confirm payment -> family un-archives and activates FAMILY_PRO
    const paidNewFam = await request(app.getHttpServer())
      .post(`/api/v2/billing/orders/by-token/${newFamCheckout.body.public_token}/sandbox-confirm`)
      .expect(201);
    expect(paidNewFam.body.status).toBe('paid');

    const afterPaidList = await request(app.getHttpServer())
      .get('/api/v2/families')
      .set('Authorization', `Bearer ${memberToken}`)
      .expect(200);
    const activated = afterPaidList.body.find((f: { id: string }) => f.id === pendingFamilyId);
    expect(activated).toBeTruthy();
    expect(activated.plan_code).toBe('FAMILY_PRO');
    expect(activated.subscription_status).toBe('active');
  });
});
