import { useEffect, useState } from 'react'
import { journalApi, type JournalSuggestion } from './journalApi'

interface Props {
  familyId: string
  memberIds: string[]
  sourceEventId?: string
}

export default function JournalHint({ familyId, memberIds, sourceEventId }: Props) {
  const key = `${familyId}|${memberIds.join(',')}|${sourceEventId ?? ''}`
  const [result, setResult] = useState<{ key: string; data: JournalSuggestion | null } | null>(null)

  useEffect(() => {
    const [family, members, source] = key.split('|')
    if (!members && !source) return
    let cancelled = false
    journalApi
      .suggestion(family, members ? members.split(',') : [], source || undefined)
      .then((res) => {
        if (!cancelled) setResult({ key, data: res.suggestion })
      })
      .catch(() => {
        // Gợi ý không bắt buộc, lỗi thì không chặn việc tạo dịp giỗ.
      })
    return () => {
      cancelled = true
    }
  }, [key])

  const hint = result?.key === key ? result.data : null
  if (!hint) return null

  return (
    <aside role="note" className="prep-alert">
      <strong>Lưu ý từ {hint.title} ({hint.solar_year})</strong>
      <p>{hint.lessons_learned || hint.summary}</p>
      {hint.leftover_notes && <p>Thừa / thiếu: {hint.leftover_notes}</p>}
      {hint.recommended_trays_next_year !== null && <p>Số mâm gợi ý: {hint.recommended_trays_next_year}</p>}
    </aside>
  )
}
