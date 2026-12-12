import type { Plan } from '../../lib/api'

/** Chi phí một năm cho `people` tài khoản; null khi gói không đủ chỗ. */
export const planCost = (plan: Plan, people: number) =>
  plan.member_limit === null ? people * plan.price : people <= plan.member_limit ? plan.price : null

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
