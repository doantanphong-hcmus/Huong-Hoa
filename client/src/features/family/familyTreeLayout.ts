import type { FamilyMemberRecord } from '../../data/familyStore'

export interface TreeUnit {
  key: string
  primary: FamilyMemberRecord
  spouse: FamilyMemberRecord | null
}

export interface TreeGenerationRow {
  key: string
  generation: number
  label: string
  units: TreeUnit[]
}

export interface ConnectorLine {
  key: string
  d: string
}

const RANK_ORDER = ['Hai', 'Ba', 'Tư', 'Năm', 'Sáu', 'Bảy', 'Tám', 'Chín', 'Út']

function rankScore(rank: string | null): number {
  if (!rank) return 999
  if (rank === 'Út') return 900
  const idx = RANK_ORDER.indexOf(rank)
  return idx === -1 ? 999 : idx
}

function compareMembers(a: FamilyMemberRecord, b: FamilyMemberRecord): number {
  const birthDiff = (a.birth_year ?? 9999) - (b.birth_year ?? 9999)
  if (birthDiff !== 0) return birthDiff
  const rankDiff = rankScore(a.southern_rank) - rankScore(b.southern_rank)
  if (rankDiff !== 0) return rankDiff
  return a.name.localeCompare(b.name, 'vi')
}

function hasParentInTree(member: FamilyMemberRecord, byId: ReadonlyMap<string, FamilyMemberRecord>): boolean {
  return Boolean((member.father_id && byId.has(member.father_id)) || (member.mother_id && byId.has(member.mother_id)))
}

function pickPrimaryInCouple(
  a: FamilyMemberRecord,
  b: FamilyMemberRecord,
  byId: ReadonlyMap<string, FamilyMemberRecord>,
): [FamilyMemberRecord, FamilyMemberRecord] {
  const aBlood = hasParentInTree(a, byId)
  const bBlood = hasParentInTree(b, byId)
  if (aBlood !== bBlood) return aBlood ? [a, b] : [b, a]
  return compareMembers(a, b) <= 0 ? [a, b] : [b, a]
}

function pairUnitsInList(
  list: FamilyMemberRecord[],
  byId: ReadonlyMap<string, FamilyMemberRecord>,
): TreeUnit[] {
  const inList = new Set(list.map((m) => m.id))
  const used = new Set<string>()
  const units: TreeUnit[] = []
  const sorted = [...list].sort(compareMembers)

  for (const member of sorted) {
    if (used.has(member.id)) continue
    used.add(member.id)
    const spouse =
      member.spouse_id && inList.has(member.spouse_id) && !used.has(member.spouse_id)
        ? byId.get(member.spouse_id) ?? null
        : null
    if (spouse) {
      used.add(spouse.id)
      const [primary, partner] = pickPrimaryInCouple(member, spouse, byId)
      units.push({ key: `${primary.id}:${partner.id}`, primary, spouse: partner })
    } else {
      units.push({ key: member.id, primary: member, spouse: null })
    }
  }
  return units
}

/**
 * Builds all visible generations in genealogical branch order so siblings stay
 * grouped under their parents and spouses sit side-by-side without crossing lines.
 */
export function buildFullTreeRows(members: FamilyMemberRecord[]): TreeGenerationRow[] {
  if (!members.length) return []
  const byId = new Map(members.map((m) => [m.id, m]))
  const generations = Array.from(new Set(members.map((m) => m.generation))).sort((a, b) => a - b)

  const unitOrderByMember = new Map<string, number>()
  const rows: TreeGenerationRow[] = []

  for (const gen of generations) {
    const genMembers = members.filter((m) => m.generation === gen)
    const units = pairUnitsInList(genMembers, byId)

    const parentOrderFor = (unit: TreeUnit): number => {
      const candidates = [unit.primary, ...(unit.spouse ? [unit.spouse] : [])]
      let best = Number.MAX_SAFE_INTEGER
      for (const person of candidates) {
        if (person.father_id && unitOrderByMember.has(person.father_id)) {
          best = Math.min(best, unitOrderByMember.get(person.father_id)!)
        }
        if (person.mother_id && unitOrderByMember.has(person.mother_id)) {
          best = Math.min(best, unitOrderByMember.get(person.mother_id)!)
        }
      }
      return best
    }

    units.sort((a, b) => {
      const orderDiff = parentOrderFor(a) - parentOrderFor(b)
      if (orderDiff !== 0) return orderDiff
      return compareMembers(a.primary, b.primary)
    })

    units.forEach((unit, idx) => {
      unitOrderByMember.set(unit.primary.id, idx)
      if (unit.spouse) unitOrderByMember.set(unit.spouse.id, idx)
    })

    rows.push({
      key: `gen-${gen}`,
      generation: gen,
      label: `ĐỜI THỨ ${gen}`,
      units,
    })
  }

  return rows
}

/**
 * Builds the 3-generation slice centered around `focusMember` (parents, same-gen
 * peers & their spouses, and direct children & their spouses).
 */
export function buildThreeGenRows(
  members: FamilyMemberRecord[],
  focusMember: FamilyMemberRecord | undefined,
): TreeGenerationRow[] {
  if (!focusMember) return []
  const byId = new Map(members.map((m) => [m.id, m]))

  const parents = members.filter(
    (m) => m.id === focusMember.father_id || m.id === focusMember.mother_id,
  )

  const sameGenBase = members.filter((m) => {
    if (m.id === focusMember.id) return true
    if (m.id === focusMember.spouse_id || m.spouse_id === focusMember.id) return true
    const shareFather = focusMember.father_id && m.father_id === focusMember.father_id
    const shareMother = focusMember.mother_id && m.mother_id === focusMember.mother_id
    return Boolean(shareFather || shareMother)
  })
  const sameGenSet = new Set(sameGenBase.map((m) => m.id))
  for (const person of sameGenBase) {
    if (person.spouse_id && byId.has(person.spouse_id)) {
      sameGenSet.add(person.spouse_id)
    }
  }
  const sameGenPeers = members.filter((m) => sameGenSet.has(m.id))

  const childrenBase = members.filter(
    (m) => m.father_id === focusMember.id || m.mother_id === focusMember.id,
  )
  const childrenSet = new Set(childrenBase.map((m) => m.id))
  for (const child of childrenBase) {
    if (child.spouse_id && byId.has(child.spouse_id)) {
      childrenSet.add(child.spouse_id)
    }
  }
  const children = members.filter((m) => childrenSet.has(m.id))

  return [
    {
      key: 'upper',
      generation: focusMember.generation - 1,
      label: 'THẾ HỆ CHA MẸ',
      units: pairUnitsInList(parents, byId),
    },
    {
      key: 'current',
      generation: focusMember.generation,
      label: `THẾ HỆ ĐỜI ${focusMember.generation} (TÂM ĐIỂM)`,
      units: pairUnitsInList(sameGenPeers, byId),
    },
    {
      key: 'lower',
      generation: focusMember.generation + 1,
      label: 'THẾ HỆ CON CÁI',
      units: pairUnitsInList(children, byId),
    },
  ].filter((row) => row.units.length > 0)
}
