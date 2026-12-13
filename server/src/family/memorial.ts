import type {
  MemorialHouseholdItem,
  MemorialTaskItem,
} from '../preparations/dto/preparations.dto.js';
import type { FamilyMemberRecord } from './dto/save-family-member.dto.js';
import {
  dateKey,
  jdFromDate,
  jdToDate,
  lunarToSolar,
  solarToLunar,
} from './lunar.js';

export interface MemorialEventRecord {
  id: string;
  date: string;
  title: string;
  lunar: string;
  place: string;
  kind: string;
  note: string;
  time: string;
  eve_date: string;
  eve_lunar: string;
  eve_time: string;
  tasks: MemorialTaskItem[];
  households: MemorialHouseholdItem[];
}

export function buildMemorials(members: FamilyMemberRecord[], year: number) {
  if (!Number.isInteger(year) || year < 1801 || year > 2198)
    throw new RangeError('Năm xem phải từ 1801 đến 2198.');
  const events: MemorialEventRecord[] = [];
  const warnings: string[] = [];
  for (const member of members) {
    if (member.death_year === null || member.is_hidden) continue;
    if (!member.lunar_day || !member.lunar_month) {
      warnings.push(`${member.name}: chưa có đủ ngày tháng giỗ âm lịch.`);
      continue;
    }
    if (!member.death_lunar_year)
      warnings.push(
        `${member.name}: thiếu năm mất âm lịch, chưa phân loại giỗ.`,
      );
    // A Gregorian year overlaps two lunar years; the following year's eve may also be December 31.
    for (const lunarYear of [year - 1, year, year + 1]) {
      const anniversary = member.death_lunar_year
        ? lunarYear - member.death_lunar_year
        : null;
      if (anniversary !== null && anniversary <= 0) continue;
      let hasLeap = true;
      try {
        lunarToSolar(1, member.lunar_month, lunarYear, true);
      } catch {
        hasLeap = false;
      }
      const policy = member.leap_policy ?? 'regular';
      const months = hasLeap
        ? policy === 'both'
          ? [false, true]
          : [policy === 'leap']
        : [false];
      for (const leap of months) {
        let actualDay = member.lunar_day;
        let solar;
        let note = '';
        try {
          solar = lunarToSolar(actualDay, member.lunar_month, lunarYear, leap);
        } catch (error) {
          if (actualDay !== 30) throw error;
          actualDay = 29;
          solar = lunarToSolar(actualDay, member.lunar_month, lunarYear, leap);
          note =
            'Ngày giỗ gốc là 30; tháng năm nay chỉ có 29 ngày, cúng ngày 29.';
        }
        const eve = jdToDate(
          jdFromDate(solar.day, solar.month, solar.year) - 1,
        );
        if (solar.year < member.death_year) continue;
        const eveLunar = solarToLunar(eve.day, eve.month, eve.year);
        if (solar.year !== year && eve.year !== year) continue;
        const kind =
          anniversary === null
            ? 'Chưa xác định loại giỗ'
            : anniversary === 1
              ? 'Tiểu tường'
              : anniversary === 2
                ? 'Đại tường'
                : 'Cát kỵ';
        events.push({
          id: `${member.id}:${lunarYear}:${leap ? 'leap' : 'regular'}`,
          date: dateKey(solar),
          title: `Giỗ ${member.honorific ? member.honorific + ' ' : ''}${member.name}`,
          kind,
          note,
          lunar: `${actualDay}/${member.lunar_month}${leap ? ' nhuận' : ''}/${lunarYear} âm lịch`,
          place: 'Chưa cập nhật địa điểm',
          time: (member.default_worship_time ?? '10:00').slice(0, 5),
          eve_date: dateKey(eve),
          eve_lunar: `${eveLunar.day}/${eveLunar.month}${eveLunar.leap ? ' nhuận' : ''}/${eveLunar.year} âm lịch`,
          eve_time: (member.eve_worship_time ?? '17:00').slice(0, 5),
          tasks: [],
          households: [],
        });
      }
    }
  }
  return {
    events: events.sort(
      (a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id),
    ),
    warnings,
  };
}
