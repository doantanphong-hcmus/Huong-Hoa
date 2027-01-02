import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { createPortal } from 'react-dom'
import {
  prayerApi,
  regions,
  ritualKinds,
  type PrayerInput,
  type PrayerTemplate,
  type Region,
  type RitualKind,
} from './prayerApi'
import '../../styles/prayer.css'

interface Props {
  familyId: string
  eventId: string
  anniversaryKind: string
  enabled: boolean
  onUpgrade: () => void
}

type Draft = PrayerInput & { id?: string }

const message = (err: unknown) => (err instanceof Error ? err.message : 'Có lỗi xảy ra, vui lòng thử lại.')

export default function PrayerTab({ familyId, eventId, anniversaryKind, enabled, onUpgrade }: Props) {
  const [templates, setTemplates] = useState<PrayerTemplate[] | null>(null)
  const [canWrite, setCanWrite] = useState(false)
  const [selectedId, setSelectedId] = useState('')
  const [kindFilter, setKindFilter] = useState('')
  const [regionFilter, setRegionFilter] = useState('')
  const [rendered, setRendered] = useState<{ id: string; title: string; text: string } | null>(null)
  const [version, setVersion] = useState(0)
  const [large, setLarge] = useState(false)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const filteredTemplates = (templates ?? []).filter(
    (t) =>
      (!kindFilter || t.ritual_kind === kindFilter) &&
      (!regionFilter || t.region_dialect === regionFilter || t.region_dialect === 'all'),
  )
  const effectiveSelectedId = filteredTemplates.some((t) => t.id === selectedId)
    ? selectedId
    : (filteredTemplates[0]?.id ?? '')

  const load = useCallback(
    async (preferId?: string) => {
      try {
        const data = await prayerApi.list(familyId)
        setTemplates(data.templates)
        setCanWrite(data.can_write)
        const pick =
          data.templates.find((t) => t.id === preferId) ??
          data.templates.find((t) => t.ritual_kind === anniversaryKind) ??
          data.templates[0]
        setSelectedId(pick?.id ?? '')
        setVersion((v) => v + 1)
      } catch (err) {
        setError(message(err))
      }
    },
    [familyId, anniversaryKind],
  )

  useEffect(() => {
    if (enabled) void Promise.resolve().then(() => load())
  }, [enabled, load])

  useEffect(() => {
    if (!effectiveSelectedId) return
    let cancelled = false
    prayerApi
      .render(familyId, eventId, effectiveSelectedId)
      .then((data) => {
        if (!cancelled) setRendered({ id: effectiveSelectedId, title: data.template.title, text: data.text })
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(message(err))
      })
    return () => {
      cancelled = true
    }
  }, [familyId, eventId, effectiveSelectedId, version])

  if (!enabled) {
    return (
      <section className="prep-panel">
        <p className="prep-empty">Gói hiện tại chưa có Kho văn khấn.</p>
        <button type="button" className="prep-btn-primary" onClick={onUpgrade}>Xem gói nâng cấp</button>
      </section>
    )
  }

  const defaultKind: RitualKind = anniversaryKind in ritualKinds ? (anniversaryKind as RitualKind) : 'cat_ky'
  const selected = filteredTemplates.find((t) => t.id === effectiveSelectedId)
  const shown = rendered?.id === effectiveSelectedId ? rendered : null
  const isOwn = Boolean(selected?.family_id)

  const copyOf = (t: PrayerTemplate): Draft => ({
    ritual_kind: t.ritual_kind,
    region_dialect: t.region_dialect,
    title: `${t.title} (bản của nhà)`.slice(0, 140),
    body_template: t.body_template,
  })

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!draft) return
    setBusy(true)
    setError('')
    try {
      const { id, ...input } = draft
      const data = await prayerApi.save(familyId, input, id)
      setDraft(null)
      setRendered(null)
      setKindFilter('')
      setRegionFilter('')
      await load(data.template.id)
    } catch (err) {
      setError(message(err))
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    if (!selected || !window.confirm(`Xóa bài "${selected.title}"?`)) return
    setBusy(true)
    setError('')
    try {
      await prayerApi.remove(familyId, selected.id)
      await load()
    } catch (err) {
      setError(message(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="prep-panel">
      <div className="prep-panel-heading">
        <h3>Văn khấn</h3>
        {canWrite && !draft && (
          <button
            type="button"
            className="prep-btn-primary"
            onClick={() => setDraft({ ritual_kind: defaultKind, region_dialect: 'all', title: '', body_template: '' })}
          >
            + Soạn bài mới
          </button>
        )}
      </div>

      {error && <p className="prep-alert" role="alert">{error}</p>}

      {draft ? (
        <form className="prayer-form" onSubmit={(e) => void save(e)}>
          <label>
            Tên bài
            <input required minLength={2} maxLength={140} value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
          </label>
          <label>
            Loại lễ
            <select value={draft.ritual_kind}
              onChange={(e) => setDraft({ ...draft, ritual_kind: e.target.value as RitualKind })}>
              {Object.entries(ritualKinds).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>
          <label>
            Vùng miền
            <select value={draft.region_dialect}
              onChange={(e) => setDraft({ ...draft, region_dialect: e.target.value as Region })}>
              {Object.entries(regions).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>
          <label>
            Nội dung
            <textarea required rows={14} maxLength={10000} value={draft.body_template}
              onChange={(e) => setDraft({ ...draft, body_template: e.target.value })} />
          </label>
          <small>Biến tự điền: {'{{family_name}}, {{address}}, {{ancestors_list}}, {{lunar_date_text}}'}</small>
          <div className="prayer-actions">
            <button type="submit" className="prep-btn-primary" disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu'}</button>
            <button type="button" className="prep-btn-secondary" disabled={busy} onClick={() => setDraft(null)}>Hủy</button>
          </div>
        </form>
      ) : !templates ? (
        !error && <p role="status">Đang mở kho văn khấn…</p>
      ) : templates.length === 0 ? (
        <p className="prep-empty">Chưa có bài văn khấn nào.</p>
      ) : (
        <>
          <div className="prayer-filters">
            <label className="prayer-picker">
              Loại lễ
              <select value={kindFilter} onChange={(e) => { setError(''); setKindFilter(e.target.value) }}>
                <option value="">Tất cả loại lễ</option>
                {Object.entries(ritualKinds).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
            </label>
            <label className="prayer-picker">
              Vùng miền
              <select value={regionFilter} onChange={(e) => { setError(''); setRegionFilter(e.target.value) }}>
                <option value="">Tất cả vùng miền</option>
                {Object.entries(regions).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
            </label>
          </div>
          {!selected ? (
            <p className="prep-empty">Không có bài văn khấn phù hợp bộ lọc.</p>
          ) : (
            <>
              <label className="prayer-picker">
                Chọn bài
                <select value={effectiveSelectedId} onChange={(e) => { setError(''); setSelectedId(e.target.value) }}>
                  {filteredTemplates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title} · {ritualKinds[t.ritual_kind]} · {regions[t.region_dialect]}{t.family_id ? ' · Bản của nhà' : ''}
                    </option>
                  ))}
                </select>
              </label>
              <div className="prayer-actions">
                <button type="button" className="prep-btn-secondary" aria-pressed={large} onClick={() => setLarge((v) => !v)}>
                  Chữ lớn
                </button>
                <button type="button" className="prep-btn-secondary" disabled={!shown} onClick={() => window.print()}>In A4</button>
                {canWrite && (
                  <button type="button" className="prep-btn-secondary" onClick={() => setDraft(copyOf(selected))}>Lưu bản riêng</button>
                )}
                {canWrite && isOwn && (
                  <>
                    <button type="button" className="prep-btn-secondary"
                      onClick={() => setDraft({
                        id: selected.id,
                        ritual_kind: selected.ritual_kind,
                        region_dialect: selected.region_dialect,
                        title: selected.title,
                        body_template: selected.body_template,
                      })}>
                      Sửa
                    </button>
                    <button type="button" className="prep-btn-danger" disabled={busy} onClick={() => void remove()}>Xóa</button>
                  </>
                )}
              </div>
              {shown ? (
                <article className={`prayer-text${large ? ' is-large' : ''}`}>{shown.text}</article>
              ) : (
                !error && <p role="status">Đang điền thông tin…</p>
              )}
            </>
          )}
        </>
      )}

      {shown && !draft && createPortal(
        <div className="prayer-print">
          <h1>{shown.title}</h1>
          <div>{shown.text}</div>
        </div>,
        document.body,
      )}
    </section>
  )
}
