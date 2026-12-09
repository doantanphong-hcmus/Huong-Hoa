import { LunarDate } from 'lunar-date-vn'

/** Đổi ngày âm sang dương; nếu ngày 30 rơi vào tháng thiếu thì thử ngày 29. */
export function lunarToSolar(lunarDay: number, lunarMonth: number, lunarYear: number): Date | null {
  for (let day = lunarDay; day >= Math.max(1, lunarDay - 1); day--) {
    try {
      const lunar = new LunarDate({
        day,
        month: lunarMonth,
        year: lunarYear,
        yearIndex: 0,
        hour: 0,
      })
      lunar.init()
      const solar = lunar.toSolarDate()
      if (!solar) continue

      const info = solar.get()
      return new Date(info.year, info.month - 1, info.day)
    } catch {
      // thử ngày âm nhỏ hơn khi tháng không đủ ngày
    }
  }
  return null
}