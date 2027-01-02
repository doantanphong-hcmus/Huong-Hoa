import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { journalApi, type JournalData, type JournalInput } from './journalApi'

const empty: JournalInput = {
  summary: '',
  lessons_learned: '',
  leftover_notes: '',
  recommended_trays_next_year: null,
  is_sealed: false,
}
const fields = [
  ['summary', 'Tóm tắt buổi giỗ'],
  ['lessons_learned', 'Kinh nghiệm rút ra'],
  ['leftover_notes', 'Đồ còn thừa / thiếu'],
] as const

const message = (err: unknown) => (err instanceof Error ? err.message : 'Có lỗi xảy ra, vui lòng thử lại.')

export default function JournalTab({ familyId, eventId }: { familyId: string; eventId: string }) {
  const [data, setData] = useState<JournalData | null>(null)
  const [form, setForm] = useState<JournalInput>(empty)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    let cancelled = false
    journalApi
      .get(familyId, eventId)
      .then((res) => {
        if (cancelled) return
        setData(res)
        setForm(res.journal ?? empty)
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(message(err))
      })
    return () => {
      cancelled = true
    }
  }, [familyId, eventId])

  const change = (patch: Partial<JournalInput>) => {
    setSaved(false)
    setForm((current) => ({ ...current, ...patch }))
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (form.is_sealed && !data?.journal?.is_sealed &&
      !window.confirm('Niêm phong rồi thì chỉ Trưởng tộc sửa được. Tiếp tục?')) return
    setBusy(true)
    setError('')
    try {
      const res = await journalApi.save(familyId, eventId, form)
      setData(res)
      setForm(res.journal ?? empty)
      setSaved(true)
    } catch (err) {
      setError(message(err))
    } finally {
      setBusy(false)
    }
  }

  const readOnly = !data?.can_write

  return (
    <section className="prep-panel">
      <div className="prep-panel-heading">
        <h3>Đúc kết sau giỗ</h3>
      </div>
      {error && <p className="prep-alert" role="alert">{error}</p>}
      {!data ? (
        !error && <p role="status">Đang mở sổ đúc kết…</p>
      ) : !data.ready ? (
        <p className="prep-empty">Ghi đúc kết được khi dịp giỗ đang chuẩn bị hoặc đã hoàn tất. Mở lại tab sau khi đổi trạng thái.</p>
      ) : readOnly && !data.journal ? (
        <p className="prep-empty">Chưa có đúc kết kinh nghiệm cho dịp giỗ này.</p>
      ) : (
        <form onSubmit={(e) => void submit(e)} style={{ display: 'grid', gap: '.9rem' }}>
          {data.journal?.is_sealed && <p role="status">Sổ đã niêm phong.</p>}
          {fields.map(([key, label]) => (
            <label key={key} style={{ display: 'grid', gap: '.4rem' }}>
              {label}
              <textarea rows={4} maxLength={3000} required={key === 'summary'} readOnly={readOnly}
                value={form[key]} onChange={(e) => change({ [key]: e.target.value })} />
            </label>
          ))}
          <label style={{ display: 'grid', gap: '.4rem' }}>
            Số mâm gợi ý cho năm sau
            <input type="number" min={0} max={1000} step={1} readOnly={readOnly}
              value={form.recommended_trays_next_year ?? ''}
              onChange={(e) => {
                if (e.target.value === '') {
                  change({ recommended_trays_next_year: null })
                  return
                }
                const parsed = Number(e.target.value)
                change({ recommended_trays_next_year: Number.isNaN(parsed) ? null : parsed })
              }} />
          </label>
          {!readOnly && (
            <>
              <label>
                <input type="checkbox" checked={form.is_sealed}
                  onChange={(e) => change({ is_sealed: e.target.checked })} />{' '}
                Niêm phong (lưu trữ)
              </label>
              <button type="submit" className="prep-btn-primary" disabled={busy}>
                {busy ? 'Đang lưu…' : 'Lưu đúc kết'}
              </button>
            </>
          )}
          {saved && <p role="status">Đã lưu.</p>}
        </form>
      )}
    </section>
  )
}
