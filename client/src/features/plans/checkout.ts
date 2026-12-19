import type { Plan } from '../../lib/api'

/** Chi phí một năm cho `people` tài khoản; null khi gói không đủ chỗ. */
export const planCost = (plan: Plan, people: number) =>
  plan.member_limit === null ? people * plan.price : people <= plan.member_limit ? plan.price : null

export function checkoutAmount(plan: Plan, seatCount: number): number {
  if (plan.id !== 'payg') return plan.price
  const normalized = Number.isFinite(seatCount) ? Math.max(1, Math.min(10000, Math.floor(seatCount))) : 1
  return plan.price * normalized
}

export function formatOrderCode(orderCode?: number | null, familyId?: string | null): string {
  if (orderCode != null && Number.isFinite(orderCode)) return `HH-${orderCode}`
  return `HH-${(familyId ?? '').slice(0, 8).toUpperCase() || 'PENDING'}`
}

export function cheapestPlan(plans: Plan[], people: number) {
  let best: Plan | undefined
  for (const plan of plans) {
    const cost = planCost(plan, people)
    if (cost !== null && (!best || cost < (planCost(best, people) ?? Infinity))) best = plan
  }
  return best
}

export const titleCase = (text: string) => text.trim().replace(/\s+/g, ' ').toLocaleLowerCase('vi').replace(/(^|\s)\p{L}/gu, (c) => c.toLocaleUpperCase('vi'))

/** "nguyễn" + "bến tre" → "Họ Nguyễn · Bến Tre"; bỏ chữ "Họ" nếu người dùng đã gõ. */
export function familyTitle(lineage: string, hometown: string) {
  const name = titleCase(lineage.replace(/^\s*(dòng\s+)?họ\s+/iu, ''))
  if (!name) return ''
  const place = titleCase(hometown)
  return place ? `Họ ${name} · ${place}` : `Họ ${name}`
}

/** Tên gọi tiếng Việt là chữ cuối: "Nguyễn Thị Lan" → "Lan". */
export const givenName = (fullName: string) => titleCase(fullName).split(' ').pop() ?? ''

const DOMAIN_TYPOS: Record<string, string> = {
  'gmial.com': 'gmail.com', 'gmai.com': 'gmail.com', 'gmal.com': 'gmail.com', 'gamil.com': 'gmail.com', 'gmail.co': 'gmail.com', 'gmail.con': 'gmail.com', 'gmail.vn': 'gmail.com',
  'yahooo.com': 'yahoo.com', 'yaho.com': 'yahoo.com', 'hotmial.com': 'hotmail.com', 'outlok.com': 'outlook.com', 'icloud.co': 'icloud.com',
}

/** Gợi ý sửa lỗi gõ tên miền email hay gặp; null khi không thấy lỗi. */
export function emailSuggestion(email: string) {
  const [user, domain, extra] = email.trim().toLowerCase().split('@')
  const fixed = extra === undefined && user && domain ? DOMAIN_TYPOS[domain] : undefined
  return fixed ? `${user}@${fixed}` : null
}

export const oneYearLater = (from: Date) => new Date(from.getFullYear() + 1, from.getMonth(), from.getDate())
export const formatDate = (date: Date) => date.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })
export const seatPhrase = (plan: Plan) => plan.member_limit ? `Bạn + ${plan.member_limit - 1} người thân` : 'Bạn + không giới hạn người thân'

/** 34 tỉnh, thành sau sáp nhập 01/07/2025 (Nghị quyết 202/2025/QH15). shortcut: danh sách tĩnh, sửa tay nếu địa giới đổi lần nữa. */
export const CITIES = ['Cần Thơ', 'Đà Nẵng', 'Hà Nội', 'Hải Phòng', 'Hồ Chí Minh', 'Huế']
export const PROVINCES = [
  'An Giang', 'Bắc Ninh', 'Cà Mau', 'Cao Bằng', 'Đắk Lắk', 'Điện Biên', 'Đồng Nai', 'Đồng Tháp', 'Gia Lai', 'Hà Tĩnh',
  'Hưng Yên', 'Khánh Hòa', 'Lai Châu', 'Lâm Đồng', 'Lạng Sơn', 'Lào Cai', 'Nghệ An', 'Ninh Bình', 'Phú Thọ', 'Quảng Ngãi',
  'Quảng Ninh', 'Quảng Trị', 'Sơn La', 'Tây Ninh', 'Thái Nguyên', 'Thanh Hóa', 'Tuyên Quang', 'Vĩnh Long',
]

const DIGITS = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín']
/** Đọc một nhóm 3 chữ số; `full` = không phải nhóm đầu nên phải đọc cả "không trăm", "linh". */
function readGroup(n: number, full: boolean) {
  const [a, b, c] = [Math.floor(n / 100), Math.floor(n / 10) % 10, n % 10]
  const words: string[] = []
  if (full || a) words.push(DIGITS[a], 'trăm')
  if (b === 0 && c && (full || a)) words.push('linh')
  else if (b === 1) words.push('mười')
  else if (b > 1) words.push(DIGITS[b], 'mươi')
  if (c === 1 && b > 1) words.push('mốt')
  else if (c === 5 && b > 0) words.push('lăm')
  else if (c) words.push(DIGITS[c])
  return words
}

/** 249000 → "Hai trăm bốn mươi chín nghìn đồng" (dòng "viết bằng chữ" trên biên nhận). shortcut: chỉ tới hàng trăm tỷ, đủ cho giá gói. */
export function vndInWords(amount: number) {
  const groups: number[] = []
  for (let n = Math.round(amount); n > 0; n = Math.floor(n / 1000)) groups.push(n % 1000)
  const words = groups.map((g, i) => g ? [...readGroup(g, i < groups.length - 1), ['', 'nghìn', 'triệu', 'tỷ'][i]] : []).reverse().flat()
  const text = `${words.length ? words.filter(Boolean).join(' ') : 'không'} đồng`
  return text[0].toUpperCase() + text.slice(1)
}
