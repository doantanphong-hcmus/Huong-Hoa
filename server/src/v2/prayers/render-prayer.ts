export type PrayerVars = Partial<
  Record<
    'family_name' | 'address' | 'ancestors_list' | 'lunar_date_text',
    string | null
  >
>;

const KEYS = ['family_name', 'address', 'ancestors_list', 'lunar_date_text'];

export function renderPrayer(template: string, vars: PrayerVars): string {
  return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (match, key: string) => {
    if (!KEYS.includes(key)) return match;
    return vars[key as keyof PrayerVars]?.trim() || '……';
  });
}

export function lunarDateText(
  day: number | null,
  month: number | null,
  year: number,
  leap: boolean,
  eve = false,
): string | null {
  // Lễ Tiên thường là ngày trước chính giỗ. Nếu chính giỗ mùng 1 thì ngày trước
  // có thể là 29 hoặc 30 tháng trước, nên để trống cho người dùng tự điền.
  if (!day || !month || (eve && day === 1)) return null;
  const d = eve ? day - 1 : day;
  return `${d <= 10 ? 'mùng ' : ''}${d} tháng ${month}${leap ? ' nhuận' : ''} năm ${year} âm lịch`;
}
