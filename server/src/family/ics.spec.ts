import { describe, expect, it } from 'vitest';
import { buildMemorialsIcs, escapeIcsText, foldIcsLine } from './ics.js';
import type { MemorialEventRecord } from './memorial.js';

describe('RFC 5545 Memorials .ics generator', () => {
  const sampleEvent: MemorialEventRecord = {
    id: 'm1:2026:regular',
    date: '2026-12-13',
    title: 'Giỗ Cụ Nguyễn Văn An, Trưởng tộc; Chi 1',
    lunar: '05/11/2026 âm lịch',
    place: 'Từ đường họ Nguyễn, Quận 1',
    kind: 'Cát kỵ',
    note: 'Ngày giỗ gốc là 30\nCúng ngày 29',
    time: '23:00',
    eve_date: '2026-12-12',
    eve_lunar: '04/11/2026 âm lịch',
    eve_time: '17:30',
    tasks: [],
    households: [],
  };

  it('produces valid CRLF VCALENDAR with VTIMEZONE, Tien thuong & Chinh gio VEVENTs, and VALARMs', () => {
    const ics = buildMemorialsIcs([sampleEvent], {
      calendarName: 'Lịch giỗ Họ Nguyễn 2026',
      dtstamp: new Date('2026-12-01T00:00:00Z'),
    });

    expect(ics.endsWith('\r\n')).toBe(true);
    const rawLines = ics.split('\r\n');
    expect(rawLines[0]).toBe('BEGIN:VCALENDAR');
    expect(rawLines).toContain('VERSION:2.0');
    expect(rawLines).toContain('X-WR-TIMEZONE:Asia/Ho_Chi_Minh');
    expect(rawLines).toContain('TZID:Asia/Ho_Chi_Minh');

    // Unfold to verify properties across folded UTF-8 lines
    const unfolded = ics.replace(/\r\n /g, '');
    expect(unfolded).toContain('UID:m1-2026-regular-eve@huonghoa.vn');
    expect(unfolded).toContain('UID:m1-2026-regular-main@huonghoa.vn');
    expect(unfolded).toContain('DTSTART;TZID=Asia/Ho_Chi_Minh:20261212T173000');
    expect(unfolded).toContain('DTEND;TZID=Asia/Ho_Chi_Minh:20261212T193000');
    // 23:00 + 2 hours rolls over midnight cleanly to next day 01:00
    expect(unfolded).toContain('DTSTART;TZID=Asia/Ho_Chi_Minh:20261213T230000');
    expect(unfolded).toContain('DTEND;TZID=Asia/Ho_Chi_Minh:20261214T010000');
    expect(unfolded).toContain('TRIGGER:-P3D');
    expect(unfolded).toContain('TRIGGER:-P1D');
    expect(unfolded).toContain(
      'SUMMARY:Chính giỗ · Giỗ Cụ Nguyễn Văn An\\, Trưởng tộc\\; Chi 1',
    );
    expect(unfolded).toContain('Ngày giỗ gốc là 30\\nCúng ngày 29');
  });

  it('folds long Vietnamese UTF-8 lines within 75 octets without splitting multi-byte characters', () => {
    const longText =
      'SUMMARY:' +
      'Giỗ Cụ Ông Nguyễn Văn Trường Thọ Phước Lộc An Khang Thịnh Vượng '.repeat(3);
    const folded = foldIcsLine(longText);
    const physicalLines = folded.split('\r\n');
    expect(physicalLines.length).toBeGreaterThan(1);
    for (let i = 0; i < physicalLines.length; i++) {
      const part = physicalLines[i];
      if (i > 0) expect(part.startsWith(' ')).toBe(true);
      expect(Buffer.byteLength(part, 'utf8')).toBeLessThanOrEqual(75);
    }
    const restored = folded.replace(/\r\n /g, '');
    expect(restored).toBe(longText);
    expect(restored.includes('\uFFFD')).toBe(false);
  });

  it('escapes RFC 5545 delimiters and handles empty event arrays', () => {
    expect(escapeIcsText('a\\b;c,d\ne')).toBe('a\\\\b\\;c\\,d\\ne');
    const empty = buildMemorialsIcs([]);
    expect(empty).toContain('BEGIN:VCALENDAR\r\n');
    expect(empty).toContain('END:VCALENDAR\r\n');
    expect(empty).not.toContain('BEGIN:VEVENT');
  });
});
