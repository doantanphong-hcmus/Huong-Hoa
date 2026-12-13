import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

@Injectable()
export class SupabaseService {
  private getConfig(): { url: string; key: string } {
    const url =
      process.env.SUPABASE_URL?.trim() || process.env.VITE_SUPABASE_URL?.trim();
    const key =
      process.env.SUPABASE_PUBLISHABLE_KEY?.trim() ||
      process.env.SUPABASE_ANON_KEY?.trim() ||
      process.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();

    if (!url || !key) {
      throw new ServiceUnavailableException(
        'Chưa cấu hình Supabase cho backend (SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY).',
      );
    }

    return { url, key };
  }

  createAdminClient(): SupabaseClient {
    const { url } = this.getConfig();
    const key =
      process.env.SUPABASE_SECRET_KEY?.trim() ||
      process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
    if (!key)
      throw new ServiceUnavailableException(
        'Backend chưa cấu hình SUPABASE_SECRET_KEY để cấp tài khoản.',
      );
    return createClient(url, key, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
  }

  /** Creates an anonymous Supabase client for auth operations. */
  createAnonClient(): SupabaseClient {
    const { url, key } = this.getConfig();
    return createClient(url, key, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }

  /** Creates a per-request Supabase client scoped to the caller's JWT for RLS. */
  createUserClient(accessToken: string, familyId?: string): SupabaseClient {
    const { url, key } = this.getConfig();
    return createClient(url, key, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
      global: {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          // PostgREST exposes this to SQL; hh_family_owner() checks membership.
          ...(familyId ? { 'x-family-id': familyId } : {}),
        },
      },
    });
  }
}
