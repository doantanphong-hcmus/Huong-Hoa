/** Hồ Ngọc Đức, Thuật toán tính âm lịch (18/08/2008).
 * https://honguyenviet.com/amlich/calrules.html
 * Astronomical formulae: Jean Meeus, Astronomical Algorithms (1998).
 * Project implementation of the published method, Vietnam UTC+7.
 */
const floor = Math.floor;
const rad = Math.PI / 180;
const sin = (degrees: number) => Math.sin(degrees * rad);
export interface SolarDate {
  day: number;
  month: number;
  year: number;
}
export interface LunarDate extends SolarDate {
  leap: boolean;
}

export function jdFromDate(day: number, month: number, year: number): number {
  const a = floor((14 - month) / 12);
  const y = year + 4800 - a;
  const m = month + 12 * a - 3;
  return (
    day +
    floor((153 * m + 2) / 5) +
    365 * y +
    floor(y / 4) -
    floor(y / 100) +
    floor(y / 400) -
    32045
  );
}

export function jdToDate(jd: number): SolarDate {
  const a = jd + 32044;
  const b = floor((4 * a + 3) / 146097);
  const c = a - floor((b * 146097) / 4);
  const d = floor((4 * c + 3) / 1461);
  const e = c - floor((1461 * d) / 4);
  const m = floor((5 * e + 2) / 153);
  return {
    day: e - floor((153 * m + 2) / 5) + 1,
    month: m + 3 - 12 * floor(m / 10),
    year: b * 100 + d - 4800 + floor(m / 10),
  };
}

function newMoon(k: number): number {
  const t = k / 1236.85,
    t2 = t * t,
    t3 = t2 * t;
  const mean =
    2415020.75933 +
    29.53058868 * k +
    0.0001178 * t2 -
    0.000000155 * t3 +
    0.00033 * sin(166.56 + 132.87 * t - 0.009173 * t2);
  const m = 359.2242 + 29.10535608 * k - 0.0000333 * t2 - 0.00000347 * t3;
  const mp = 306.0253 + 385.81691806 * k + 0.0107306 * t2 + 0.00001236 * t3;
  const f = 21.2964 + 390.67050646 * k - 0.0016528 * t2 - 0.00000239 * t3;
  const correction =
    (0.1734 - 0.000393 * t) * sin(m) +
    0.0021 * sin(2 * m) -
    0.4068 * sin(mp) +
    0.0161 * sin(2 * mp) -
    0.0004 * sin(3 * mp) +
    0.0104 * sin(2 * f) -
    0.0051 * sin(m + mp) -
    0.0074 * sin(m - mp) +
    0.0004 * sin(2 * f + m) -
    0.0004 * sin(2 * f - m) -
    0.0006 * sin(2 * f + mp) +
    0.001 * sin(2 * f - mp) +
    0.0005 * sin(2 * mp + m);
  const delta =
    t < -11
      ? 0.001 +
        0.000839 * t +
        0.0002261 * t2 -
        0.00000845 * t3 -
        0.000000081 * t * t3
      : -0.000278 + 0.000265 * t + 0.000262 * t2;
  return floor(mean + correction - delta + 0.5 + 7 / 24);
}

function sunLongitude(jd: number): number {
  const t = (jd - 2451545.5 - 7 / 24) / 36525,
    t2 = t * t;
  const m = 357.5291 + 35999.0503 * t - 0.0001559 * t2 - 0.00000048 * t * t2;
  const longitude =
    (280.46645 +
      36000.76983 * t +
      0.0003032 * t2 +
      (1.9146 - 0.004817 * t - 0.000014 * t2) * sin(m) +
      (0.019993 - 0.000101 * t) * sin(2 * m) +
      0.00029 * sin(3 * m)) *
    rad;
  return floor(
    ((longitude - Math.PI * 2 * floor(longitude / (Math.PI * 2))) / Math.PI) *
      6,
  );
}

function month11(year: number): number {
  const k = floor((jdFromDate(31, 12, year) - 2415021) / 29.530588853);
  const moon = newMoon(k);
  return sunLongitude(moon) >= 9 ? newMoon(k - 1) : moon;
}

function leapOffset(a11: number): number {
  const k = floor((a11 - 2415021.076998695) / 29.530588853 + 0.5);
  let i = 1,
    arc = sunLongitude(newMoon(k + i)),
    last: number;
  do {
    last = arc;
    arc = sunLongitude(newMoon(k + ++i));
  } while (arc !== last && i < 14);
  return i - 1;
}

export function solarToLunar(
  day: number,
  month: number,
  year: number,
): LunarDate {
  const jd = jdFromDate(day, month, year);
  const k = floor((jd - 2415021.076998695) / 29.530588853);
  let start = newMoon(k + 1);
  if (start > jd) start = newMoon(k);
  let a11 = month11(year),
    b11 = a11,
    lunarYear: number;
  if (a11 >= start) {
    lunarYear = year;
    a11 = month11(year - 1);
  } else {
    lunarYear = year + 1;
    b11 = month11(year + 1);
  }
  const diff = floor((start - a11) / 29);
  let lunarMonth = diff + 11,
    leap = false;
  if (b11 - a11 > 365) {
    const offset = leapOffset(a11);
    if (diff >= offset) {
      lunarMonth = diff + 10;
      leap = diff === offset;
    }
  }
  if (lunarMonth > 12) lunarMonth -= 12;
  if (lunarMonth >= 11 && diff < 4) lunarYear--;
  return { day: jd - start + 1, month: lunarMonth, year: lunarYear, leap };
}

export function lunarToSolar(
  day: number,
  month: number,
  year: number,
  leap = false,
): SolarDate {
  if (
    ![day, month, year].every(Number.isInteger) ||
    day < 1 ||
    day > 30 ||
    month < 1 ||
    month > 12 ||
    year < 1800 ||
    year > 2199
  )
    throw new RangeError('Ngày âm lịch không hợp lệ (1800–2199).');
  const a11 = month11(month < 11 ? year - 1 : year);
  const b11 = month11(month < 11 ? year : year + 1);
  let offset = (month + 1) % 12;
  if (b11 - a11 > 365) {
    const leapOff = leapOffset(a11);
    const leapMonth = (leapOff + 10) % 12 || 12;
    if (leap && month !== leapMonth)
      throw new RangeError('Không có tháng nhuận này.');
    if (leap || offset >= leapOff) offset++;
  } else if (leap) throw new RangeError('Năm này không có tháng nhuận.');
  const k = floor(0.5 + (a11 - 2415021.076998695) / 29.530588853);
  const result = jdToDate(newMoon(k + offset) + day - 1);
  const check = solarToLunar(result.day, result.month, result.year);
  if (
    check.day !== day ||
    check.month !== month ||
    check.year !== year ||
    check.leap !== leap
  )
    throw new RangeError('Ngày âm lịch không tồn tại trong tháng này.');
  return result;
}

export function dateKey(date: SolarDate): string {
  return `${date.year}-${String(date.month).padStart(2, '0')}-${String(date.day).padStart(2, '0')}`;
}
