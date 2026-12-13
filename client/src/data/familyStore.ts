import { apiRequest } from '../lib/api'

export interface FamilyMemberRecord {
  id: string
  name: string
  role: string
  generation: number
  birth_year: number | null
  death_year: number | null
  southern_rank: string | null
  father_id: string | null
  mother_id: string | null
  spouse_id: string | null
  death_lunar_year?: number | null
  death_lunar_leap?: boolean
  leap_policy?: 'regular' | 'leap' | 'both'
  eve_worship_time?: string
  lunar_day: number | null
  lunar_month: number | null
  default_worship_time: string | null
  favorite_foods: string[]
  honorific: string | null
  portrait_url: string | null
  biography: string
  grave_location: string
  grave_map_url: string | null
  is_hidden: boolean
}

export type FamilyMemberDraft = Omit<FamilyMemberRecord, 'id' | 'is_hidden'> & {
  id?: string
  is_hidden?: boolean
}

export function validateMemberDates(member: FamilyMemberDraft): string | null {
  const currentYear = new Date().getFullYear()
  if (member.birth_year !== null && (member.birth_year < 1800 || member.birth_year > currentYear)) {
    return `Năm sinh phải nằm trong khoảng 1800 – ${currentYear}.`
  }
  if (member.death_year !== null && (member.death_year < 1800 || member.death_year > currentYear)) {
    return `Năm mất phải nằm trong khoảng 1800 – ${currentYear}.`
  }
  if (member.birth_year !== null && member.death_year !== null && member.death_year < member.birth_year) {
    return 'Năm mất phải lớn hơn hoặc bằng năm sinh.'
  }
  if (member.death_year === null && (member.lunar_day !== null || member.lunar_month !== null || member.death_lunar_year != null || member.death_lunar_leap)) {
    return 'Chỉ nhập ngày giỗ âm lịch khi đã có năm mất.'
  }
  return null
}

export function buildGraveDirectionsUrl(
  member: Pick<FamilyMemberRecord, 'grave_map_url' | 'grave_location'>,
): string | null {
  const mapInput = member.grave_map_url?.trim() ?? ''
  if (/^https?:\/\//i.test(mapInput)) {
    return mapInput
  }
  const destination = mapInput || member.grave_location.trim()
  if (!destination) return null
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}`
}

export function buildGraveSearchUrl(
  member: Pick<FamilyMemberRecord, 'grave_map_url' | 'grave_location'>,
): string | null {
  const mapInput = member.grave_map_url?.trim() ?? ''
  if (/^https?:\/\//i.test(mapInput)) {
    return mapInput
  }
  const query = mapInput || member.grave_location.trim()
  if (!query) return null
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`
}

export function buildGraveEmbedUrl(
  member: Pick<FamilyMemberRecord, 'grave_map_url' | 'grave_location'>,
): string | null {
  const mapInput = member.grave_map_url?.trim() ?? ''
  const coordMatch = mapInput.match(/(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/)
  if (coordMatch) {
    return `https://maps.google.com/maps?q=${coordMatch[1]},${coordMatch[2]}&z=16&output=embed`
  }
  const address = member.grave_location.trim()
  if (address) {
    return `https://maps.google.com/maps?q=${encodeURIComponent(address)}&z=15&output=embed`
  }
  return null
}

export function loadFamily(): Promise<FamilyMemberRecord[]> {
  return apiRequest<FamilyMemberRecord[]>('/api/family')
}

export async function saveFamilyMember(member: FamilyMemberDraft): Promise<string> {
  const { id } = await apiRequest<{ id: string }>('/api/family/members', {
    method: 'POST',
    body: JSON.stringify(member),
  })
  return id
}

export function setMemberHidden(memberId: string, hidden: boolean): Promise<{ ok: boolean }> {
  return apiRequest<{ ok: boolean }>(`/api/family/members/${encodeURIComponent(memberId)}/visibility`, {
    method: 'PATCH',
    body: JSON.stringify({ hidden }),
  })
}

export async function uploadPortrait(file: File): Promise<string> {
  const formData = new FormData()
  formData.append('file', file)
  const { url } = await apiRequest<{ url: string }>('/api/family/portraits', {
    method: 'POST',
    body: formData,
  })
  return url
}
