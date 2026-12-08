import { UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../src/auth/auth.service.js';
import { FamilyController } from '../src/family/family.controller.js';
import { FamilyService } from '../src/family/family.service.js';
import type { SupabaseService } from '../src/supabase/supabase.service.js';
import type { FamilyMemberRecord } from '../src/family/dto/save-family-member.dto.js';

describe('Memorial API (HTTP, family data mocked)', () => {
  let app: INestApplication;
  const service = new FamilyService({} as SupabaseService);
  const load = vi.spyOn(service, 'loadFamily').mockResolvedValue([
    {
      id: 'a',
      name: 'Test',
      death_year: 2022,
      death_lunar_year: 2022,
      lunar_day: 30,
      lunar_month: 6,
      leap_policy: 'both',
      is_hidden: false,
    } as FamilyMemberRecord,
  ]);
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [FamilyController],
      providers: [
        Reflector,
        {
          provide: AuthService,
          useValue: {
            getSessionUser: async (token: string) => {
              if (!token) throw new UnauthorizedException();
              return { user: { role: 'Member' } };
            },
          },
        },
        { provide: FamilyService, useValue: service },
      ],
    }).compile();
    app = module.createNestApplication();
    await app.init();
  });
  afterAll(async () => {
    await app.close();
  });
  it('requires bearer authorization and rejects invalid year', async () => {
    await request(app.getHttpServer())
      .get('/api/family/memorials?year=2025')
      .expect(401);
    await request(app.getHttpServer())
      .get('/api/family/memorials?year=2025.5')
      .set('Authorization', 'Bearer test-token')
      .expect(400);
    expect(load).not.toHaveBeenCalled();
  });
  it('returns both occurrences with conversion and adjustment over HTTP', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/family/memorials?year=2025')
      .set('Authorization', 'Bearer test-token')
      .expect(200);
    expect(
      response.body.events.map((event: { date: string }) => event.date),
    ).toEqual(['2025-07-24', '2025-08-22']);
    expect(response.body.events[1].note).toContain('29');
    expect(response.body.events[1].kind).toBe('Cát kỵ');
    expect(load).toHaveBeenCalledWith('test-token');
  });
});
