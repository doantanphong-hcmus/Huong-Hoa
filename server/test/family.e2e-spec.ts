import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FamilyController } from '../src/family/family.controller.js';
import { FamilyService } from '../src/family/family.service.js';
import { AuthService } from '../src/auth/auth.service.js';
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
        { provide: FamilyService, useValue: service },
        { provide: AuthService, useValue: { getSessionUser: vi.fn().mockResolvedValue({ user: { id: 'member', role: 'Member' } }) } },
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
    expect(load).toHaveBeenCalledWith('test-token', undefined);
  });

  it('forwards valid x-family-id header and rejects invalid x-family-id header', async () => {
    load.mockClear();
    const validFamilyId = '00000000-0000-4000-8000-000000000099';
    await request(app.getHttpServer())
      .get('/api/family/memorials?year=2025')
      .set('Authorization', 'Bearer test-token')
      .set('x-family-id', validFamilyId)
      .expect(200);
    expect(load).toHaveBeenCalledWith('test-token', validFamilyId);

    load.mockClear();
    await request(app.getHttpServer())
      .get('/api/family/memorials?year=2025')
      .set('Authorization', 'Bearer test-token')
      .set('x-family-id', 'not-a-valid-uuid')
      .expect(400);
    expect(load).not.toHaveBeenCalled();
  });

  it('loads the family once for multiple years and returns the bootstrap members', async () => {
    load.mockClear();
    const response = await request(app.getHttpServer())
      .get('/api/family/memorials?years=2025,2026,2025')
      .set('Authorization', 'Bearer test-token')
      .expect(200);
    expect(
      response.body.calendars.map(
        (calendar: { year: number }) => calendar.year,
      ),
    ).toEqual([2025, 2026]);
    expect(response.body.members).toHaveLength(1);
    expect(response.body.calendars[0].events).toHaveLength(2);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it.each([
    'years=2025,2026,2027,2028',
    'years=2025,nope',
    'years=',
    'years=2025&year=2026',
    'years=2025.5',
  ])('rejects an invalid batch before reading data: %s', async (query) => {
    load.mockClear();
    await request(app.getHttpServer())
      .get('/api/family/memorials?' + query)
      .set('Authorization', 'Bearer test-token')
      .expect(400);
    expect(load).not.toHaveBeenCalled();
  });

  it('exports RFC 5545 .ics calendar for a full year and single occasion_key', async () => {
    load.mockClear();
    const validFamilyId = '00000000-0000-4000-8000-000000000099';
    const yearRes = await request(app.getHttpServer())
      .get('/api/family/memorials.ics?year=2025')
      .set('Authorization', 'Bearer test-token')
      .set('x-family-id', validFamilyId)
      .expect(200);
    expect(yearRes.headers['content-type']).toContain('text/calendar');
    expect(yearRes.headers['content-disposition']).toContain('.ics');
    expect(yearRes.text).toContain('BEGIN:VCALENDAR');
    expect(yearRes.text).toContain('UID:a-2025-regular-main@huonghoa.vn');
    expect(yearRes.text).toContain('UID:a-2025-leap-eve@huonghoa.vn');
    expect(load).toHaveBeenCalledWith('test-token', validFamilyId);

    const singleRes = await request(app.getHttpServer())
      .get('/api/family/memorials.ics?year=2025&occasion_key=a:2025:regular')
      .set('Authorization', 'Bearer test-token')
      .expect(200);
    expect(singleRes.text).toContain('UID:a-2025-regular-main@huonghoa.vn');
    expect(singleRes.text).not.toContain('UID:a-2025-leap-main@huonghoa.vn');

    await request(app.getHttpServer())
      .get('/api/family/memorials.ics?year=2025&occasion_key=missing')
      .set('Authorization', 'Bearer test-token')
      .expect(404);

    await request(app.getHttpServer())
      .get('/api/family/memorials.ics?year=2025')
      .expect(401);

    await request(app.getHttpServer())
      .get('/api/family/memorials.ics?year=2025.5')
      .set('Authorization', 'Bearer test-token')
      .expect(400);
  });
});
