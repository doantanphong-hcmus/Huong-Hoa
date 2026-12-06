import type { FamilyMemberRecord } from '../../data/familyStore'

const SOUTHERN_RANKS = ['Hai', 'Ba', 'Tư', 'Năm', 'Sáu', 'Bảy', 'Tám', 'Chín', 'Út'] as const

export function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLocaleLowerCase('vi')
    .trim()
}

function getRankIndex(rank: string | null): number {
  if (!rank) return 999
  if (rank === 'Út') return 900
  const idx = SOUTHERN_RANKS.indexOf(rank as (typeof SOUTHERN_RANKS)[number])
  return idx === -1 ? 999 : idx
}

export function formatSouthernRankLabel(member: FamilyMemberRecord): string {
  if (!member.southern_rank) return member.role
  if (member.southern_rank === 'Út') return 'Út'
  return `Thứ ${member.southern_rank}`
}

export function getKinshipTitle(target: FamilyMemberRecord, focus: FamilyMemberRecord): string {
  if (target.id === focus.id) return 'Tâm điểm'
  if (focus.spouse_id === target.id || target.spouse_id === focus.id) return 'Vợ/Chồng'
  if (focus.father_id === target.id) return 'Cha'
  if (focus.mother_id === target.id) return 'Mẹ'
  if (target.father_id === focus.id || target.mother_id === focus.id) {
    return target.southern_rank ? `Con (${target.southern_rank})` : 'Con'
  }

  const sameParent =
    (focus.father_id && target.father_id === focus.father_id) ||
    (focus.mother_id && target.mother_id === focus.mother_id)

  if (sameParent) {
    const focusRank = getRankIndex(focus.southern_rank)
    const targetRank = getRankIndex(target.southern_rank)
    const focusBirth = focus.birth_year ?? 9999
    const targetBirth = target.birth_year ?? 9999

    const isOlder =
      target.southern_rank && focus.southern_rank
        ? targetRank < focusRank
        : targetBirth !== focusBirth
          ? targetBirth < focusBirth
          : false

    if (isOlder) {
      return target.southern_rank ? `Anh/Chị ${target.southern_rank}` : 'Anh/Chị'
    }
    return target.southern_rank ? `Em (${target.southern_rank})` : 'Em'
  }

  if (target.generation < focus.generation) return 'Bề trên'
  if (target.generation > focus.generation) return 'Con cháu/Hậu duệ'
  return 'Họ hàng'
}