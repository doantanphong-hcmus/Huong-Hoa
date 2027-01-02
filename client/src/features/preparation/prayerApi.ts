import { v2Request } from '../../lib/v2Api'

export const ritualKinds = {
  tien_thuong: 'Tiên thường',
  tieu_tuong: 'Tiểu tường',
  dai_tuong: 'Đại tường',
  cat_ky: 'Cát kỵ',
  hiep_ky: 'Hiệp kỵ',
  thanh_minh: 'Thanh minh',
  chap_ma: 'Chạp mả',
  tat_nien: 'Tất niên',
} as const
export const regions = { all: 'Chung', north: 'Miền Bắc', central: 'Miền Trung', south: 'Miền Nam' } as const

export type RitualKind = keyof typeof ritualKinds
export type Region = keyof typeof regions

export interface PrayerInput {
  ritual_kind: RitualKind
  region_dialect: Region
  title: string
  body_template: string
}
export interface PrayerTemplate extends PrayerInput {
  id: string
  family_id: string | null
}

const base = (familyId: string) => `/api/v2/families/${familyId}`

export const prayerApi = {
  list: (familyId: string) =>
    v2Request<{ templates: PrayerTemplate[]; can_write: boolean }>(`${base(familyId)}/prayer-templates`),
  render: (familyId: string, eventId: string, id: string) =>
    v2Request<{ template: PrayerTemplate; text: string }>(`${base(familyId)}/events/${eventId}/prayers/${id}`),
  save: (familyId: string, input: PrayerInput, id?: string) =>
    v2Request<{ template: PrayerTemplate }>(`${base(familyId)}/prayer-templates${id ? `/${id}` : ''}`, {
      method: id ? 'PATCH' : 'POST',
      body: JSON.stringify(input),
    }),
  remove: (familyId: string, id: string) =>
    v2Request<{ deleted: boolean }>(`${base(familyId)}/prayer-templates/${id}`, { method: 'DELETE' }),
}
