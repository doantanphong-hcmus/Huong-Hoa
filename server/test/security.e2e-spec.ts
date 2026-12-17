import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { afterEach, describe, it, vi } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { SupabaseService } from '../src/supabase/supabase.service.js';

function createSupabaseMock() {
  return {
    createAnonClient: () => ({
      auth: {
        signInWithPassword: vi.fn().mockResolvedValue({
          data: { session: null },
          error: { message: 'Invalid login credentials' },
        }),
        getUser: vi.fn(async (token: string) => ({
          data: {
            user:
              token === 'admin-token'
                ? {
                    id: '00000000-0000-4000-8000-000000000001',
                    email: 'admin@example.com',
                    user_metadata: { full_name: 'Admin' },
                    app_metadata: { hh_must_change_password: false },
                  }
                : null,
          },
          error: token === 'admin-token' ? null : { message: 'Invalid token' },
        })),
      },
    }),
    createUserClient: (_token: string, familyId?: string) => ({
      rpc: vi.fn(async (name: string) => {
        if (name === 'get_family_access') {
          return {
            data: {
              role: 'Admin',
              family_owner_id:
                familyId ?? '00000000-0000-4000-8000-000000000011',
            },
            error: null,
          };
        }
        return { data: [], error: null };
      }),
    }),
    createAdminClient: () => ({
      auth: { admin: {} },
    }),
  };
}

async function createThrottledApp(): Promise<NestExpressApplication<App>> {
  const moduleFixture = await Test.createTestingModule({
    imports: [AppModule],
  })
    .overrideProvider(SupabaseService)
    .useValue(createSupabaseMock())
    .compile();

  const app = moduleFixture.createNestApplication<NestExpressApplication<App>>();
  app.set('trust proxy', 1);
  await app.init();
  return app;
}

describe('Security Hardening — Multi-tier Rate Limiting & Trust Proxy (e2e)', () => {
  const origLimit = process.env.THROTTLE_LIMIT;
  const origTtl = process.env.THROTTLE_TTL_MS;
  const origDisabled = process.env.THROTTLE_DISABLED;
  const origChecksum = process.env.PAYOS_CHECKSUM_KEY;
  let app: NestExpressApplication<App> | null = null;

  afterEach(async () => {
    if (origLimit === undefined) delete process.env.THROTTLE_LIMIT;
    else process.env.THROTTLE_LIMIT = origLimit;
    if (origTtl === undefined) delete process.env.THROTTLE_TTL_MS;
    else process.env.THROTTLE_TTL_MS = origTtl;
    if (origDisabled === undefined) delete process.env.THROTTLE_DISABLED;
    else process.env.THROTTLE_DISABLED = origDisabled;
    if (origChecksum === undefined) delete process.env.PAYOS_CHECKSUM_KEY;
    else process.env.PAYOS_CHECKSUM_KEY = origChecksum;

    if (app) {
      await app.close();
      app = null;
    }
  });

  it('throttles POST /api/plans/checkout at 3/60s per client IP via trust proxy', async () => {
    delete process.env.THROTTLE_LIMIT;
    delete process.env.THROTTLE_TTL_MS;
    delete process.env.THROTTLE_DISABLED;
    app = await createThrottledApp();
    const server = app.getHttpServer();

    for (let i = 0; i < 3; i++) {
      await request(server)
        .post('/api/plans/checkout')
        .set('X-Forwarded-For', '203.0.113.10')
        .send({})
        .expect(400);
    }

    await request(server)
      .post('/api/plans/checkout')
      .set('X-Forwarded-For', '203.0.113.10')
      .send({})
      .expect(429);

    // IP khác sau proxy không bị ảnh hưởng
    await request(server)
      .post('/api/plans/checkout')
      .set('X-Forwarded-For', '203.0.113.11')
      .send({})
      .expect(400);
  });

  it('throttles POST /api/auth/login at 5/60s per IP + email and ignores spoofed leftmost X-Forwarded-For', async () => {
    delete process.env.THROTTLE_LIMIT;
    delete process.env.THROTTLE_TTL_MS;
    delete process.env.THROTTLE_DISABLED;
    app = await createThrottledApp();
    const server = app.getHttpServer();

    for (let i = 0; i < 5; i++) {
      await request(server)
        .post('/api/auth/login')
        .set('X-Forwarded-For', '203.0.113.20')
        .send({ email: 'user1@example.com', password: 'wrong-password' })
        .expect(401);
    }

    await request(server)
      .post('/api/auth/login')
      .set('X-Forwarded-For', '203.0.113.20')
      .send({ email: 'user1@example.com', password: 'wrong-password' })
      .expect(429);

    // Giả mạo IP đầu chuỗi X-Forwarded-For nhưng Nginx thêm IP thật ở cuối -> trust proxy=1 vẫn chặn
    await request(server)
      .post('/api/auth/login')
      .set('X-Forwarded-For', '198.51.100.99, 203.0.113.20')
      .send({ email: 'user1@example.com', password: 'wrong-password' })
      .expect(429);

    // Email khác từ cùng IP vẫn được phép thử
    await request(server)
      .post('/api/auth/login')
      .set('X-Forwarded-For', '203.0.113.20')
      .send({ email: 'user2@example.com', password: 'wrong-password' })
      .expect(401);
  });

  it('throttles POST /api/auth/refresh and POST /api/auth/password at 10/60s', async () => {
    delete process.env.THROTTLE_LIMIT;
    delete process.env.THROTTLE_TTL_MS;
    delete process.env.THROTTLE_DISABLED;
    app = await createThrottledApp();
    const server = app.getHttpServer();

    for (let i = 0; i < 10; i++) {
      await request(server)
        .post('/api/auth/refresh')
        .set('X-Forwarded-For', '203.0.113.30')
        .send({})
        .expect(400);
    }
    await request(server)
      .post('/api/auth/refresh')
      .set('X-Forwarded-For', '203.0.113.30')
      .send({})
      .expect(429);

    for (let i = 0; i < 10; i++) {
      await request(server)
        .post('/api/auth/password')
        .set('Authorization', 'Bearer admin-token')
        .set('X-Forwarded-For', '203.0.113.31')
        .send({ password: 'short' })
        .expect(400);
    }
    await request(server)
      .post('/api/auth/password')
      .set('Authorization', 'Bearer admin-token')
      .set('X-Forwarded-For', '203.0.113.31')
      .send({ password: 'short' })
      .expect(429);
  });

  it('throttles POST /api/accounts at 10/60s keyed by x-family-id', async () => {
    delete process.env.THROTTLE_LIMIT;
    delete process.env.THROTTLE_TTL_MS;
    delete process.env.THROTTLE_DISABLED;
    app = await createThrottledApp();
    const server = app.getHttpServer();

    const familyA = '11111111-1111-4111-8111-111111111111';
    const familyB = '22222222-2222-4222-8222-222222222222';

    for (let i = 0; i < 10; i++) {
      await request(server)
        .post('/api/accounts')
        .set('Authorization', 'Bearer admin-token')
        .set('x-family-id', familyA)
        .set('X-Forwarded-For', `203.0.113.${40 + i}`)
        .send({})
        .expect(400);
    }

    // Dù đổi IP, cùng familyA vẫn chạm ngưỡng 10/60s
    await request(server)
      .post('/api/accounts')
      .set('Authorization', 'Bearer admin-token')
      .set('x-family-id', familyA)
      .set('X-Forwarded-For', '203.0.113.99')
      .send({})
      .expect(429);

    // Gia đình khác không bị ảnh hưởng
    await request(server)
      .post('/api/accounts')
      .set('Authorization', 'Bearer admin-token')
      .set('x-family-id', familyB)
      .set('X-Forwarded-For', '203.0.113.40')
      .send({})
      .expect(400);
  });

  it('respects THROTTLE_LIMIT and THROTTLE_TTL_MS overrides for global default routes', async () => {
    process.env.THROTTLE_LIMIT = '3';
    process.env.THROTTLE_TTL_MS = '250';
    delete process.env.THROTTLE_DISABLED;
    app = await createThrottledApp();
    const server = app.getHttpServer();

    for (let i = 0; i < 3; i++) {
      await request(server)
        .get('/')
        .set('X-Forwarded-For', '203.0.113.50')
        .expect(200);
    }

    await request(server)
      .get('/')
      .set('X-Forwarded-For', '203.0.113.50')
      .expect(429);

    await new Promise((resolve) => setTimeout(resolve, 300));

    await request(server)
      .get('/')
      .set('X-Forwarded-For', '203.0.113.50')
      .expect(200);
  });

  it('skips rate limiting on POST /api/payments/webhook/payos (@SkipThrottle)', async () => {
    process.env.THROTTLE_LIMIT = '3';
    process.env.THROTTLE_TTL_MS = '60000';
    process.env.PAYOS_CHECKSUM_KEY = 'checksum-secret';
    delete process.env.THROTTLE_DISABLED;
    app = await createThrottledApp();
    const server = app.getHttpServer();

    for (let i = 0; i < 8; i++) {
      await request(server)
        .post('/api/payments/webhook/payos')
        .set('X-Forwarded-For', '203.0.113.77')
        .send({ data: { orderCode: 100001, amount: 99000 }, signature: '0'.repeat(64) })
        .expect(401);
    }
  });
});
