import { it as check } from 'vitest';
import assert from 'node:assert/strict';
import {
  lunarToSolar,
  solarToLunar,
  dateKey,
  jdFromDate,
  jdToDate,
} from './lunar.js';
import { buildMemorials } from './memorial.js';
import type { FamilyMemberRecord } from './dto/save-family-member.dto.js';
// Fixed external references: Ho Ngoc Duc calrules.html (1984/2004);
// Vietnamese Tet dates and leap-month starts (2023/2025).
check('published calendar anchors', () => {
  for (const [lunar, solar] of [
    [[1, 1, 1984, false], '1984-02-02'],
    [[1, 2, 2004, true], '2004-03-21'],
    [[1, 2, 2023, true], '2023-03-22'],
    [[1, 1, 2024, false], '2024-02-10'],
    [[1, 6, 2025, false], '2025-06-25'],
    [[1, 6, 2025, true], '2025-07-25'],
  ] as const)
    assert.equal(
      dateKey(lunarToSolar(lunar[0], lunar[1], lunar[2], lunar[3])),
      solar,
    );
});
check(
  'round trips every Gregorian day 1990–2035 (internal consistency)',
  () => {
    for (let jd = jdFromDate(1, 1, 1990); jd < jdFromDate(1, 1, 2036); jd++) {
      const s = jdToDate(jd),
        l = solarToLunar(s.day, s.month, s.year);
      assert.deepEqual(lunarToSolar(l.day, l.month, l.year, l.leap), s);
    }
  },
);
check('invalid dates and non-existent leap months rejected', () => {
  const invalid: Array<[number, number, number, boolean]> = [
    [30, 6, 2025, true],
    [1, 6, 2026, true],
    [1, 8, 2025, true],
    [31, 1, 2025, false],
    [1.5, 1, 2025, false],
  ];
  for (const args of invalid)
    assert.throws(() => lunarToSolar(...args), RangeError);
});
const member: FamilyMemberRecord = {
  role: 'Thủy tổ',
  generation: 1,
  birth_year: 1900,
  southern_rank: null,
  father_id: null,
  mother_id: null,
  spouse_id: null,
  death_lunar_leap: false,
  honorific: null,
  portrait_url: null,
  biography: '',
  grave_location: '',
  grave_map_url: null,
  favorite_foods: [],
  id: 'a',
  name: 'Nguyễn Văn A',
  death_year: 2022,
  death_lunar_year: 2022,
  lunar_day: 30,
  lunar_month: 6,
  leap_policy: 'both',
  is_hidden: false,
  default_worship_time: '09:30',
  eve_worship_time: '16:15',
};
check(
  '30/6: full regular month, short leap month 2025, each adjusted independently',
  () => {
    const { events } = buildMemorials([member], 2025);
    assert.equal(events.length, 2);
    assert.equal(events[0].date, '2025-07-24');
    assert.equal(events[0].note, '');
    assert.equal(events[1].date, '2025-08-22');
    assert.match(events[1].note, /29/);
    assert.equal(events[1].eve_date, '2025-08-21');
    assert.equal(events[1].time, '09:30');
    assert.equal(events[1].eve_time, '16:15');
    assert.notEqual(events[0].id, events[1].id);
  },
);
check('all 3 leap policies and fallback in non-leap year', () => {
  for (const policy of ['regular', 'leap', 'both'] as const) {
    const m = { ...member, leap_policy: policy };
    const e = buildMemorials([m], 2025).events;
    assert.equal(e.length, policy === 'both' ? 2 : 1);
    if (policy !== 'both')
      assert.equal(e[0].date, policy === 'leap' ? '2025-08-22' : '2025-07-24');
    assert.equal(buildMemorials([m], 2026).events.length, 1);
    assert.equal(
      buildMemorials([{ ...m, lunar_month: 8 }], 2025).events.length,
      1,
    );
  }
});
check('anniversary 1, 2, 3 and no event in death lunar year', () => {
  for (const [year, kind] of [
    [2023, 'Tiểu tường'],
    [2024, 'Đại tường'],
    [2025, 'Cát kỵ'],
  ] as const) {
    const events = buildMemorials(
      [{ ...member, leap_policy: 'both' }],
      year,
    ).events;
    assert.ok(events.length > 0);
    assert.ok(events.every((e) => e.kind === kind));
  }
  assert.equal(buildMemorials([member], 2022).events.length, 0);
});
check('missing data and hidden profiles', () => {
  const unknown = buildMemorials([{ ...member, death_lunar_year: null }], 2025);
  assert.equal(unknown.warnings.length, 1);
  assert.equal(unknown.events[0].kind, 'Chưa xác định loại giỗ');
  assert.equal(
    buildMemorials([{ ...member, is_hidden: true }], 2025).events.length,
    0,
  );
  assert.equal(
    buildMemorials([{ ...member, lunar_day: null }], 2025).events.length,
    0,
  );
});
check(
  'leap death month retained, annual fallback and year boundary eve',
  () => {
    assert.equal(
      buildMemorials(
        [
          {
            ...member,
            death_year: 2025,
            death_lunar_year: 2025,
            death_lunar_leap: true,
            lunar_day: 1,
          },
        ],
        2026,
      ).events[0].kind,
      'Tiểu tường',
    );
    const l = solarToLunar(1, 1, 2026);
    const m = { ...member, lunar_day: l.day, lunar_month: l.month };
    const before = buildMemorials([m], 2025).events.find(
      (e) => e.date === '2026-01-01',
    );
    assert.ok(before);
    assert.equal(before.eve_date, '2025-12-31');
  },
);
