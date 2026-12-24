import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { PGlite } from '@electric-sql/pglite';
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

export interface QueryResultRow {
  [key: string]: unknown;
}

export function hashPasswordLocal(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPasswordLocal(password: string, stored: string): boolean {
  const [salt, hashHex] = stored.split(':');
  if (!salt || !hashHex) return false;
  const derived = scryptSync(password, salt, 64);
  const expected = Buffer.from(hashHex, 'hex');
  if (derived.length !== expected.length) return false;
  return timingSafeEqual(derived, expected);
}

@Injectable()
export class LocalDbService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(LocalDbService.name);
  private db: PGlite | null = null;
  private initPromise: Promise<PGlite> | null = null;

  private resolveRepoRoot(): string {
    const candidates = [
      resolve(process.cwd()),
      resolve(process.cwd(), '..'),
      resolve(import.meta.dirname, '../../..'),
      resolve(import.meta.dirname, '../../../..'),
    ];
    for (const dir of candidates) {
      if (existsSync(resolve(dir, 'supabase/migrations_v2'))) {
        return dir;
      }
    }
    return resolve(process.cwd(), '..');
  }

  private getDataDir(): string {
    const configured = process.env.LOCAL_DB_DIR?.trim();
    if (configured === 'memory') return 'memory://';
    if (configured) return resolve(configured);
    if (process.env.VITEST === 'true' || process.env.NODE_ENV === 'test') {
      return 'memory://';
    }
    return resolve(this.resolveRepoRoot(), 'server/.local-db/huong-hoa-v2');
  }

  async onModuleInit() {
    if (process.env.DB_MODE === 'supabase-only') return;
    await this.ensureReady();
  }

  async onModuleDestroy() {
    if (this.db) {
      await this.db.close();
      this.db = null;
      this.initPromise = null;
    }
  }

  async ensureReady(): Promise<PGlite> {
    if (this.db) return this.db;
    if (!this.initPromise) {
      this.initPromise = this.bootstrap().catch((err) => {
        this.initPromise = null;
        throw err;
      });
    }
    return this.initPromise;
  }

  private async bootstrap(): Promise<PGlite> {
    const dataDir = this.getDataDir();
    if (dataDir !== 'memory://') {
      mkdirSync(dirname(dataDir), { recursive: true });
    }
    const db = new PGlite(dataDir);
    await db.waitReady;

    // 1. Minimal Supabase-compatible role & auth schema stubs for local PGlite
    await db.exec(`
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon; END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated; END IF;
      END $$;
      CREATE SCHEMA IF NOT EXISTS auth;
      CREATE SCHEMA IF NOT EXISTS private;
      CREATE TABLE IF NOT EXISTS auth.users (id uuid PRIMARY KEY);
      CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
        SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
      $$;
      CREATE TABLE IF NOT EXISTS private.local_applied_files (
        file_name text PRIMARY KEY,
        applied_at timestamptz NOT NULL DEFAULT now()
      );
    `);

    const repoRoot = this.resolveRepoRoot();
    const migrationsDir = resolve(repoRoot, 'supabase/migrations_v2');
    const seedsDir = resolve(repoRoot, 'supabase/seeds_v2');

    const migrationFiles = readdirSync(migrationsDir)
      .filter((f) => f.endsWith('.sql'))
      .sort();

    for (const file of migrationFiles) {
      const done = await db.query<{ file_name: string }>(
        'SELECT file_name FROM private.local_applied_files WHERE file_name = $1',
        [`m:${file}`],
      );
      if (done.rows.length > 0) continue;
      const sql = readFileSync(resolve(migrationsDir, file), 'utf8');
      await db.exec(sql);
      await db.query(
        'INSERT INTO private.local_applied_files (file_name) VALUES ($1)',
        [`m:${file}`],
      );
    }

    const seedFiles = existsSync(seedsDir)
      ? readdirSync(seedsDir)
          .filter((f) => f.endsWith('.sql'))
          .sort()
      : [];

    for (const file of seedFiles) {
      const done = await db.query<{ file_name: string }>(
        'SELECT file_name FROM private.local_applied_files WHERE file_name = $1',
        [`s:${file}`],
      );
      if (done.rows.length > 0) continue;
      const sql = readFileSync(resolve(seedsDir, file), 'utf8');
      await db.exec(sql);
      await db.query(
        'INSERT INTO private.local_applied_files (file_name) VALUES ($1)',
        [`s:${file}`],
      );
    }

    // Đồng bộ bổ sung cột mới trên local DB đã khởi tạo trước đó (giữ nguyên dữ liệu cũ)
    await db.exec(`
      ALTER TABLE public.families ADD COLUMN IF NOT EXISTS avatar_url text;
      ALTER TABLE public.families DROP COLUMN IF EXISTS ancestral_house_address;
      CREATE TABLE IF NOT EXISTS public.memorial_task_assignees (
        task_id     uuid NOT NULL REFERENCES public.memorial_tasks(id) ON DELETE CASCADE,
        family_id   uuid NOT NULL,
        user_id     uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
        assigned_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (task_id, user_id)
      );
      CREATE INDEX IF NOT EXISTS memorial_task_assignees_user_idx ON public.memorial_task_assignees(family_id, user_id);
      ALTER TABLE public.family_invitations ADD COLUMN IF NOT EXISTS display_code text;
      UPDATE public.family_invitations SET display_code = 'HH-DOAN26'
      WHERE id = '00000000-0000-4000-8000-000000000651' AND display_code IS NULL;
      ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS event_id uuid REFERENCES public.memorial_events(id) ON DELETE CASCADE;
      ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS reminder_stage smallint;
      ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS dedup_key text;
      ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS email_sent boolean NOT NULL DEFAULT false;
      ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS email_provider text;
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'notifications_reminder_stage_chk') THEN
          ALTER TABLE public.notifications
            ADD CONSTRAINT notifications_reminder_stage_chk
            CHECK (reminder_stage IS NULL OR reminder_stage IN (1, 3, 7));
        END IF;
      END $$;
      CREATE UNIQUE INDEX IF NOT EXISTS notifications_dedup_key_uniq
        ON public.notifications(dedup_key) WHERE dedup_key IS NOT NULL;
      CREATE UNIQUE INDEX IF NOT EXISTS notifications_user_event_stage_uniq
        ON public.notifications(user_id, event_id, reminder_stage)
        WHERE event_id IS NOT NULL AND reminder_stage IS NOT NULL;
      ALTER TABLE public.user_profiles
        ADD COLUMN IF NOT EXISTS email_reminders_enabled boolean NOT NULL DEFAULT true;
    `);

    // 2. Local-only auth tables (never deployed to Supabase cloud)
    await db.exec(`
      CREATE TABLE IF NOT EXISTS private.local_auth_credentials (
        user_id              uuid PRIMARY KEY REFERENCES public.user_profiles(id) ON DELETE CASCADE,
        password_hash        text NOT NULL,
        must_change_password boolean NOT NULL DEFAULT false,
        updated_at           timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE IF NOT EXISTS private.local_otp_codes (
        id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        email      text NOT NULL,
        purpose    text NOT NULL CHECK (purpose IN ('signup', 'reset_password')),
        code_hash  text NOT NULL,
        expires_at timestamptz NOT NULL,
        used_at    timestamptz,
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS local_otp_email_purpose_idx
        ON private.local_otp_codes(lower(email), purpose, created_at DESC);
    `);

    // Ensure seeded demo accounts have default local password: HuongHoa@2026
    const demoUsers = [
      '00000000-0000-4000-8000-000000000101',
      '00000000-0000-4000-8000-000000000102',
      '00000000-0000-4000-8000-000000000103',
      '00000000-0000-4000-8000-000000000104',
      '00000000-0000-4000-8000-000000000105',
    ];
    for (const uid of demoUsers) {
      const exists = await db.query<{ user_id: string }>(
        'SELECT user_id FROM private.local_auth_credentials WHERE user_id = $1',
        [uid],
      );
      if (exists.rows.length === 0) {
        const profile = await db.query<{ id: string }>(
          'SELECT id FROM public.user_profiles WHERE id = $1',
          [uid],
        );
        if (profile.rows.length > 0) {
          await db.query(
            `INSERT INTO private.local_auth_credentials (user_id, password_hash, must_change_password)
             VALUES ($1, $2, false) ON CONFLICT (user_id) DO NOTHING`,
            [uid, hashPasswordLocal('HuongHoa@2026')],
          );
        }
      }
    }

    this.db = db;
    this.logger.log(`Local DB v2 sẵn sàng (${dataDir}).`);
    return db;
  }

  async query<T extends QueryResultRow = QueryResultRow>(
    sql: string,
    params: unknown[] = [],
  ): Promise<{ rows: T[] }> {
    const db = await this.ensureReady();
    return db.query<T>(sql, params);
  }

  async transaction<T>(
    fn: (tx: {
      query: <R extends QueryResultRow = QueryResultRow>(
        sql: string,
        params?: unknown[],
      ) => Promise<{ rows: R[] }>;
    }) => Promise<T>,
  ): Promise<T> {
    const db = await this.ensureReady();
    return db.transaction((tx) =>
      fn({
        query: <R extends QueryResultRow = QueryResultRow>(
          sql: string,
          params: unknown[] = [],
        ) => tx.query<R>(sql, params),
      }),
    );
  }

  async resetLocalDatabase(): Promise<void> {
    const dataDir = this.getDataDir();
    await this.onModuleDestroy();
    if (dataDir !== 'memory://' && existsSync(dataDir)) {
      rmSync(dataDir, { recursive: true, force: true });
    }
    await this.ensureReady();
  }
}
