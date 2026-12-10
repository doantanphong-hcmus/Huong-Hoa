import type { FamilyMemberDraft, FamilyMemberRecord } from '../../data/familyStore'
import { normalizeText } from './kinship'

export type EditorMode = 'member' | 'tablet-add'

export function normalizeMemberName(name: string): string {
  return normalizeText(name).replace(/\s+/g, ' ')
}

export function createEmptyMemberDraft(overrides: Partial<FamilyMemberDraft> = {}): FamilyMemberDraft {
  return {
    name: '',
    role: 'Thành viên',
    generation: 1,
    birth_year: null,
    death_year: null,
    southern_rank: null,
    father_id: null,
    mother_id: null,
    spouse_id: null,
    death_lunar_year: null,
    death_lunar_leap: false,
    leap_policy: 'regular',
    eve_worship_time: '17:00',
    lunar_day: null,
    lunar_month: null,
    default_worship_time: '10:00',
    favorite_foods: [],
    honorific: null,
    portrait_url: null,
    biography: '',
    grave_location: '',
    grave_map_url: null,
    ...overrides,
  }
}

export function findMatchingMembers(
  name: string,
  members: FamilyMemberRecord[],
  excludeId?: string,
): FamilyMemberRecord[] {
  const normalized = normalizeMemberName(name)
  if (!normalized) return []
  return members.filter(
    (member) => member.id !== excludeId && normalizeMemberName(member.name) === normalized,
  )
}

export function partitionQuickAddCandidates(members: FamilyMemberRecord[]): {
  living: FamilyMemberRecord[]
  hiddenDeceased: FamilyMemberRecord[]
} {
  const living: FamilyMemberRecord[] = []
  const hiddenDeceased: FamilyMemberRecord[] = []
  for (const member of members) {
    if (member.death_year === null) {
      living.push(member)
    } else if (member.is_hidden) {
      hiddenDeceased.push(member)
    }
  }
  return { living, hiddenDeceased }
}

/**
 * Links an existing family member into the current draft without clobbering
 * worship/death fields the user has already entered in the quick-add form.
 */
export function mergeMemberIntoDraft(
  existing: FamilyMemberRecord,
  draft: FamilyMemberDraft,
  foodText: string,
  touchedFields: ReadonlySet<keyof FamilyMemberDraft>,
): { draft: FamilyMemberDraft; foodText: string } {
  const pick = <K extends keyof FamilyMemberDraft>(
    key: K,
    fallbackValue: FamilyMemberDraft[K],
  ): FamilyMemberDraft[K] => {
    if (!touchedFields.has(key)) return fallbackValue
    const typed = draft[key]
    if (typed === null || typed === undefined || typed === '') return fallbackValue
    return typed
  }

  const nextGeneration = touchedFields.has('generation') ? draft.generation : existing.generation
  const enteredFoods = foodText
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
  const mergedFoods = Array.from(new Set([...existing.favorite_foods, ...enteredFoods]))

  return {
    draft: {
      ...existing,
      name: existing.name,
      role: pick('role', existing.role),
      generation: nextGeneration,
      birth_year: pick('birth_year', existing.birth_year),
      death_year: pick('death_year', existing.death_year),
      southern_rank: pick('southern_rank', existing.southern_rank),
      father_id: nextGeneration <= 1 ? null : pick('father_id', existing.father_id),
      mother_id: nextGeneration <= 1 ? null : pick('mother_id', existing.mother_id),
      spouse_id: pick('spouse_id', existing.spouse_id),
      death_lunar_year: pick('death_lunar_year', existing.death_lunar_year ?? null),
      death_lunar_leap: touchedFields.has('death_lunar_leap')
        ? draft.death_lunar_leap
        : (existing.death_lunar_leap ?? false),
      leap_policy: touchedFields.has('leap_policy')
        ? draft.leap_policy
        : (existing.leap_policy ?? 'regular'),
      eve_worship_time: pick('eve_worship_time', existing.eve_worship_time ?? '17:00'),
      lunar_day: pick('lunar_day', existing.lunar_day),
      lunar_month: pick('lunar_month', existing.lunar_month),
      default_worship_time: pick('default_worship_time', existing.default_worship_time ?? '10:00'),
      honorific: pick('honorific', existing.honorific),
      portrait_url: pick('portrait_url', existing.portrait_url),
      biography: pick('biography', existing.biography),
      grave_location: pick('grave_location', existing.grave_location),
      grave_map_url: pick('grave_map_url', existing.grave_map_url),
      favorite_foods: mergedFoods,
    },
    foodText: mergedFoods.join(', '),
  }
}

export function validateEditorFields(
  member: FamilyMemberDraft,
  mode: EditorMode = 'member',
): Partial<Record<keyof FamilyMemberDraft, string>> {
  const errors: Partial<Record<keyof FamilyMemberDraft, string>> = {}
  const currentYear = new Date().getFullYear()
  if (!member.name.trim()) errors.name = 'Vui lòng nhập họ và tên.'
  if (!member.role.trim()) errors.role = 'Vui lòng nhập vai trò.'
  if (!Number.isInteger(member.generation) || member.generation < 1 || member.generation > 20) {
    errors.generation = 'Đời thứ phải là số nguyên từ 1 đến 20.'
  }
  if (member.birth_year !== null && (!Number.isInteger(member.birth_year) || member.birth_year < 1800 || member.birth_year > currentYear)) {
    errors.birth_year = `Năm sinh phải nằm trong khoảng 1800–${currentYear}.`
  }
  if (mode === 'tablet-add' && member.death_year === null) {
    errors.death_year = 'Vui lòng nhập năm mất để thêm vào Bài vị số.'
  }
  if (member.death_year !== null) {
    if (!Number.isInteger(member.death_year) || member.death_year < 1800 || member.death_year > currentYear) {
      errors.death_year = `Năm mất phải nằm trong khoảng 1800–${currentYear}.`
    } else if (member.birth_year !== null && member.death_year < member.birth_year) {
      errors.death_year = 'Năm mất không được nhỏ hơn năm sinh.'
    }
    if (member.death_lunar_year != null && (!Number.isInteger(member.death_lunar_year) || member.death_lunar_year < 1800 || member.death_lunar_year > currentYear)) {
      errors.death_lunar_year = `Năm mất âm lịch phải nằm trong khoảng 1800–${currentYear}.`
    }
    if (member.lunar_day !== null && (!Number.isInteger(member.lunar_day) || member.lunar_day < 1 || member.lunar_day > 30)) {
      errors.lunar_day = 'Ngày giỗ âm phải từ 1 đến 30.'
    }
    if (member.lunar_month !== null && (!Number.isInteger(member.lunar_month) || member.lunar_month < 1 || member.lunar_month > 12)) {
      errors.lunar_month = 'Tháng giỗ âm phải từ 1 đến 12.'
    }
    if ((member.lunar_day != null) !== (member.lunar_month != null)) {
      if (member.lunar_day == null) errors.lunar_day = 'Vui lòng nhập đủ ngày và tháng giỗ âm.'
      if (member.lunar_month == null) errors.lunar_month = 'Vui lòng nhập đủ ngày và tháng giỗ âm.'
    }
    if (member.death_lunar_leap && member.death_lunar_year == null) {
      errors.death_lunar_year = 'Tháng nhuận cần có năm mất âm lịch.'
    }
    if (!member.eve_worship_time?.trim()) errors.eve_worship_time = 'Vui lòng chọn giờ Tiên thường.'
    if (!member.default_worship_time?.trim()) errors.default_worship_time = 'Vui lòng chọn giờ Chính giỗ.'
  }
  return errors
}
