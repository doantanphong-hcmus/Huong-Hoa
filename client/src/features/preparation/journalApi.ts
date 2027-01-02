import { v2Request } from '../../lib/v2Api'

export interface JournalInput {
  summary: string
  lessons_learned: string
  leftover_notes: string
  recommended_trays_next_year: number | null
  is_sealed: boolean
}
export interface JournalData {
  journal: JournalInput | null
  ready: boolean
  can_write: boolean
}
export type JournalSuggestion = JournalInput & { title: string; solar_year: number }

const base = (familyId: string) => `/api/v2/families/${familyId}`

export const journalApi = {
  get: (familyId: string, eventId: string) =>
    v2Request<JournalData>(`${base(familyId)}/events/${eventId}/journal`),
  save: (familyId: string, eventId: string, input: JournalInput) =>
    v2Request<JournalData>(`${base(familyId)}/events/${eventId}/journal`, {
      method: 'PUT',
      body: JSON.stringify(input),
    }),
  suggestion: (familyId: string, memberIds: string[], sourceEventId?: string) => {
    const query = new URLSearchParams()
    if (memberIds.length) query.set('member_ids', memberIds.join(','))
    if (sourceEventId) query.set('source_event_id', sourceEventId)
    return v2Request<{ suggestion: JournalSuggestion | null }>(`${base(familyId)}/journal-suggestion?${query}`)
  },
}
