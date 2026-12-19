import type {
  HouseholdResponse,
  MemorialHouseholdItem,
  MemorialHouseholdRow,
  MemorialTaskItem,
  MemorialTaskRow,
} from './dto/preparations.dto.js';

const VALID_RESPONSES = new Set<HouseholdResponse>([
  '',
  'Chưa trả lời',
  'Có về',
  'Không về',
]);

export function mapMemorialTask(
  row: MemorialTaskRow,
  assigneeNames?: ReadonlyMap<string, string>,
): MemorialTaskItem {
  return {
    id: row.id,
    occasion_key: row.occasion_key,
    title: row.title,
    due: row.due ?? '',
    done: Boolean(row.done),
    assigned_to: row.assigned_to ?? null,
    assigned_to_name: row.assigned_to
      ? (assigneeNames?.get(row.assigned_to) ?? null)
      : null,
    created_by: row.created_by ?? null,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export function mapMemorialHousehold(
  row: MemorialHouseholdRow,
): MemorialHouseholdItem {
  const response = VALID_RESPONSES.has(row.response as HouseholdResponse)
    ? (row.response as HouseholdResponse)
    : '';
  return {
    id: row.id,
    occasion_key: row.occasion_key,
    name: row.name,
    invited: Boolean(row.invited),
    response,
    people: row.people ?? '',
    created_by: row.created_by ?? null,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}
