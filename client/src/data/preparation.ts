import type { AuthUser } from '../lib/api'
import type { HouseholdResponse, MemorialTask } from '../types/app'

export function splitByStatus<T>(items: T[], key: keyof T = 'done' as keyof T): [T[], T[]] {
  return [items.filter((item) => !item[key]), items.filter((item) => item[key])]
}

export function canToggleMemorialTask(
  task: Pick<MemorialTask, 'assigned_to'>,
  user?: Pick<AuthUser, 'id' | 'role'> | null,
): boolean {
  if (!user) return false
  if (user.role === 'Admin') return true
  return !task.assigned_to || task.assigned_to === user.id
}

const ALLOWED_HOUSEHOLD_RESPONSES = new Set<HouseholdResponse>([
  '',
  'Chưa trả lời',
  'Có về',
  'Không về',
])

export function validateHouseholdInput(
  responseInput: string | undefined,
  peopleInput: string | number | undefined,
):
  | { ok: true; response: HouseholdResponse; people: number | null }
  | { ok: false; error: string } {
  const normalizedResponse: HouseholdResponse =
    responseInput === 'Chưa trả lời' || !responseInput
      ? ''
      : (responseInput as HouseholdResponse)

  if (!ALLOWED_HOUSEHOLD_RESPONSES.has(normalizedResponse)) {
    return { ok: false, error: 'Trạng thái phản hồi không hợp lệ.' }
  }

  if (normalizedResponse !== 'Có về') {
    return { ok: true, response: normalizedResponse, people: null }
  }

  const count = Number(peopleInput)
  if (!Number.isInteger(count) || count < 1 || count > 50) {
    return { ok: false, error: 'Số người tham dự phải từ 1 đến 50.' }
  }

  return { ok: true, response: normalizedResponse, people: count }
}
