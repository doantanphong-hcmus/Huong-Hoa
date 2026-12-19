import { jdFromDate, jdToDate } from './lunar.js';
import type { MemorialEventRecord } from './memorial.js';

export interface BuildIcsOptions {
  calendarName?: string;
  dtstamp?: Date;
}

export function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

export function foldIcsLine(line: string, maxOctets = 75): string {
  if (Buffer.byteLength(line, 'utf8') <= maxOctets) return line;
  const chunks: string[] = [];
  let current = '';
  let currentBytes = 0;

  for (const ch of line) {
    const chBytes = Buffer.byteLength(ch, 'utf8');
    const limit = chunks.length === 0 ? maxOctets : maxOctets - 1;
    if (currentBytes + chBytes > limit && current.length > 0) {
      chunks.push(current);
      current = ch;
      currentBytes = chBytes;
    } else {
      current += ch;
      currentBytes += chBytes;
    }
  }
  if (current.length > 0) chunks.push(current);
  return chunks.join('\r\n ');
}

function formatUtcTimestamp(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}` +
    `T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`
  );
}

function parseTimeHm(raw: string | undefined, fallback = '10:00'): [number, number] {
  const candidate = (raw ?? fallback).trim();
  const match = candidate.match(/^(\d{1,2}):(\d{2})/);
  if (!match) return parseTimeHm(fallback, '10:00');
  const hour = Math.min(23, Math.max(0, Number(match[1])));
  const minute = Math.min(59, Math.max(0, Number(match[2])));
  return [hour, minute];
}

function formatLocalDateTime(
  isoDate: string,
  hour: number,
  minute: number,
): string {
  const [y, m, d] = isoDate.split('-');
  return `${y}${m}${d}T${String(hour).padStart(2, '0')}${String(minute).padStart(2, '0')}00`;
}

function addHoursLocal(
  isoDate: string,
  hour: number,
  minute: number,
  deltaHours: number,
): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const totalMinutes = hour * 60 + minute + deltaHours * 60;
  const dayOffset = Math.floor(totalMinutes / (24 * 60));
  const remMinutes = totalMinutes - dayOffset * 24 * 60;
  const nextDate = jdToDate(jdFromDate(d, m, y) + dayOffset);
  const endHour = Math.floor(remMinutes / 60);
  const endMinute = remMinutes % 60;
  return (
    `${nextDate.year}${String(nextDate.month).padStart(2, '0')}${String(nextDate.day).padStart(2, '0')}` +
    `T${String(endHour).padStart(2, '0')}${String(endMinute).padStart(2, '0')}00`
  );
}

function buildVEvent(params: {
  uid: string;
  dtstamp: string;
  isoDate: string;
  time: string;
  summary: string;
  description: string;
  location: string;
}): string[] {
  const [hour, minute] = parseTimeHm(params.time);
  const dtstart = formatLocalDateTime(params.isoDate, hour, minute);
  const dtend = addHoursLocal(params.isoDate, hour, minute, 2);
  const summaryEscaped = escapeIcsText(params.summary);

  return [
    'BEGIN:VEVENT',
    `UID:${params.uid}`,
    `DTSTAMP:${params.dtstamp}`,
    `DTSTART;TZID=Asia/Ho_Chi_Minh:${dtstart}`,
    `DTEND;TZID=Asia/Ho_Chi_Minh:${dtend}`,
    `SUMMARY:${summaryEscaped}`,
    `DESCRIPTION:${escapeIcsText(params.description)}`,
    `LOCATION:${escapeIcsText(params.location)}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText(`Nhắc trước 3 ngày: ${params.summary}`)}`,
    'TRIGGER:-P3D',
    'END:VALARM',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText(`Nhắc trước 1 ngày: ${params.summary}`)}`,
    'TRIGGER:-P1D',
    'END:VALARM',
    'END:VEVENT',
  ];
}

export function buildMemorialsIcs(
  events: MemorialEventRecord[],
  options: BuildIcsOptions = {},
): string {
  const dtstamp = formatUtcTimestamp(options.dtstamp ?? new Date());
  const calendarName = options.calendarName?.trim() || 'Lịch giỗ Hương Hỏa';

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Huong Hoa//Memorial Calendar//VI',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(calendarName)}`,
    'X-WR-TIMEZONE:Asia/Ho_Chi_Minh',
    'BEGIN:VTIMEZONE',
    'TZID:Asia/Ho_Chi_Minh',
    'X-LIC-LOCATION:Asia/Ho_Chi_Minh',
    'BEGIN:STANDARD',
    'TZOFFSETFROM:+0700',
    'TZOFFSETTO:+0700',
    'TZNAME:+07',
    'DTSTART:19700101T000000',
    'END:STANDARD',
    'END:VTIMEZONE',
  ];

  for (const event of events) {
    const safeId = (event.id || `${event.date}-${event.title}`).replace(
      /[^A-Za-z0-9._-]/g,
      '-',
    );
    const location = event.place || 'Gia đình';

    if (event.eve_date) {
      const eveDescParts = [
        `Lễ Tiên thường (${event.title})`,
        `Âm lịch: ${event.eve_lunar || event.lunar}`,
        event.kind ? `Nghi lễ: ${event.kind}` : '',
        event.note || '',
      ].filter(Boolean);
      lines.push(
        ...buildVEvent({
          uid: `${safeId}-eve@huonghoa.vn`,
          dtstamp,
          isoDate: event.eve_date,
          time: event.eve_time || '17:00',
          summary: `Tiên thường · ${event.title}`,
          description: eveDescParts.join('\n'),
          location,
        }),
      );
    }

    const mainDescParts = [
      `Lễ Chính giỗ (${event.title})`,
      `Âm lịch: ${event.lunar}`,
      event.kind ? `Nghi lễ: ${event.kind}` : '',
      event.note || '',
    ].filter(Boolean);
    lines.push(
      ...buildVEvent({
        uid: `${safeId}-main@huonghoa.vn`,
        dtstamp,
        isoDate: event.date,
        time: event.time || '10:00',
        summary: `Chính giỗ · ${event.title}`,
        description: mainDescParts.join('\n'),
        location,
      }),
    );
  }

  lines.push('END:VCALENDAR');
  return lines.map((line) => foldIcsLine(line)).join('\r\n') + '\r\n';
}
