import { useEffect, useState } from 'react'
import {
  v2EventsApi,
  type V2EventDetailResponse,
  type V2EventSuggestion,
} from '../../lib/v2Api'
import JournalHint from './JournalHint'

interface CreateEventModalProps {
  familyId: string
  year: number
  suggestions: V2EventSuggestion[]
  pastEvents: Array<{ id: string; title: string; solar_year: number; main_solar_date: string }>
  canUseJoint: boolean
  initialSuggestion?: V2EventSuggestion | null
  onClose: () => void
  onUpgrade: () => void
  onCreated: (detail: V2EventDetailResponse) => void
}

export default function CreateEventModal({
  familyId,
  year,
  suggestions,
  pastEvents,
  canUseJoint,
  initialSuggestion,
  onClose,
  onUpgrade,
  onCreated,
}: CreateEventModalProps) {
  const [eventType, setEventType] = useState<'individual' | 'joint' | 'clan_holiday'>(
    initialSuggestion ? 'individual' : suggestions.length > 0 ? 'individual' : 'clan_holiday',
  )
  const [selectedKeys, setSelectedKeys] = useState<string[]>(
    initialSuggestion ? [initialSuggestion.suggestion_key] : suggestions[0] ? [suggestions[0].suggestion_key] : [],
  )
  const [title, setTitle] = useState(initialSuggestion?.title ?? suggestions[0]?.title ?? '')
  const [mainSolarDate, setMainSolarDate] = useState(
    initialSuggestion?.main_solar_date ?? suggestions[0]?.main_solar_date ?? `${year}-06-01`,
  )
  const [locationName, setLocationName] = useState('')
  const [offeringTrays, setOfferingTrays] = useState(1)
  const [banquetTrays, setBanquetTrays] = useState(0)
  const [setupChoice, setSetupChoice] = useState<string>('empty')
  const [includeFavFoods, setIncludeFavFoods] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (eventType === 'individual') {
      const picked = suggestions.find((s) => s.suggestion_key === selectedKeys[0]) ?? suggestions[0]
      if (picked) {
        setSelectedKeys([picked.suggestion_key])
        setTitle(picked.title)
        setMainSolarDate(picked.main_solar_date)
      }
    } else if (eventType === 'joint') {
      const pickedList = suggestions.filter((s) => selectedKeys.includes(s.suggestion_key))
      if (pickedList.length > 0) {
        const names = pickedList.map((p) => (p.honorific ? `${p.honorific} ${p.member_name}` : p.member_name))
        setTitle(`Giỗ ghép · ${names.join(' & ')}`.slice(0, 155))
        setMainSolarDate(pickedList[0].main_solar_date)
      }
    } else if (eventType === 'clan_holiday') {
      if (!title || title.startsWith('Giỗ ')) {
        setTitle(`Lễ Thanh minh / Chạp mã ${year}`)
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventType])

  function toggleJointSuggestion(s: V2EventSuggestion) {
    setError('')
    setSelectedKeys((prev) => {
      const next = prev.includes(s.suggestion_key)
        ? prev.filter((k) => k !== s.suggestion_key)
        : [...prev, s.suggestion_key]
      const pickedList = suggestions.filter((item) => next.includes(item.suggestion_key))
      if (pickedList.length > 0) {
        const names = pickedList.map((p) => (p.honorific ? `${p.honorific} ${p.member_name}` : p.member_name))
        setTitle(`Giỗ ghép · ${names.join(' & ')}`.slice(0, 155))
        setMainSolarDate(pickedList[0].main_solar_date)
      }
      return next
    })
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')

    if (eventType === 'joint' && !canUseJoint) {
      setError('Giỗ ghép (Hiệp kỵ) dành cho gói Gia Tộc hoặc Nhà Thờ Tổ.')
      return
    }
    if (!title.trim()) { setError('Vui lòng nhập tên dịp giỗ.'); return }
    if (!mainSolarDate) { setError('Vui lòng chọn ngày Chính giỗ dương lịch.'); return }

    const pickedSuggestions = suggestions.filter((s) => selectedKeys.includes(s.suggestion_key))
    if (eventType === 'individual' && pickedSuggestions.length !== 1) {
      setError('Vui lòng chọn 1 cụ trong danh sách gợi ý.')
      return
    }
    if (eventType === 'joint' && pickedSuggestions.length < 2) {
      setError('Giỗ ghép cần chọn ít nhất 2 cụ.')
      return
    }

    const primary = pickedSuggestions[0]
    const sourceEventId = setupChoice.startsWith('clone:') ? setupChoice.slice(6) : null

    setSaving(true)
    try {
      const detail = await v2EventsApi.create(familyId, {
        event_type: eventType,
        anniversary_kind:
          eventType === 'joint'
            ? 'hiep_ky'
            : eventType === 'clan_holiday'
              ? 'holiday'
              : primary?.anniversary_kind ?? 'cat_ky',
        title: title.trim(),
        lunar_day: primary?.lunar_day ?? null,
        lunar_month: primary?.lunar_month ?? null,
        lunar_year: primary?.lunar_year ?? year,
        is_lunar_leap: primary?.is_lunar_leap ?? false,
        main_solar_date: mainSolarDate,
        eve_time: primary?.eve_time ?? '17:00',
        main_time: primary?.main_time ?? '10:00',
        location_name: locationName.trim() || null,
        offering_trays: offeringTrays,
        banquet_trays: banquetTrays,
        subjects:
          eventType === 'clan_holiday'
            ? []
            : pickedSuggestions
                .filter((s): s is V2EventSuggestion & { member_id: string } => Boolean(s.member_id))
                .map((s, idx) => ({
                  member_id: s.member_id,
                  lunar_year: s.lunar_year,
                  lunar_month_kind: s.lunar_month_kind,
                  is_primary: idx === 0,
                })),
        source_event_id: sourceEventId,
        include_favorite_foods: eventType !== 'clan_holiday' && includeFavFoods,
      })
      onCreated(detail)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Chưa tạo được dịp giỗ.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="prep-modal-backdrop"
      role="dialog"
      aria-modal="true"
      onKeyDown={(e) => { if (e.key === 'Escape' && !saving) onClose() }}
      onMouseDown={(e) => e.target === e.currentTarget && !saving && onClose()}
    >
      <form className="prep-modal prep-modal--wide" noValidate onSubmit={handleSubmit}>
        <h2>Lập kế hoạch lễ giỗ {year}</h2>

        <div className="prep-modal__seg">
          <button type="button" className={eventType === 'individual' ? 'is-active' : ''} onClick={() => { setError(''); setEventType('individual') }}>
            Giỗ riêng
          </button>
          <button type="button" className={eventType === 'joint' ? 'is-active' : ''} onClick={() => { setError(''); setEventType('joint') }}>
            Giỗ ghép{!canUseJoint ? ' (Pro)' : ''}
          </button>
          <button type="button" className={eventType === 'clan_holiday' ? 'is-active' : ''} onClick={() => { setError(''); setEventType('clan_holiday') }}>
            Lễ chung họ
          </button>
        </div>

        {eventType === 'joint' && !canUseJoint && (
          <div className="prep-modal__notice">
            <span><strong>Giỗ ghép (Hiệp kỵ)</strong> dành cho gói Gia Tộc hoặc Nhà Thờ Tổ.</span>
            <button type="button" className="prep-btn-primary prep-btn-sm" onClick={onUpgrade}>
              Xem gói nâng cấp
            </button>
          </div>
        )}

        {eventType === 'individual' && (
          <label>
            Chọn ngày giỗ gợi ý từ gia phả *
            {suggestions.length === 0 ? (
              <span style={{ fontWeight: 400, color: '#6c6454' }}>
                Các cụ trong năm {year} đều đã có kế hoạch giỗ.
              </span>
            ) : (
              <select
                value={selectedKeys[0] ?? ''}
                onChange={(e) => {
                  const key = e.target.value
                  setSelectedKeys([key])
                  const picked = suggestions.find((s) => s.suggestion_key === key)
                  if (picked) {
                    setTitle(picked.title)
                    setMainSolarDate(picked.main_solar_date)
                  }
                }}
              >
                {suggestions.map((s) => (
                  <option key={s.suggestion_key} value={s.suggestion_key}>
                    {s.title} · {s.lunar_text}
                  </option>
                ))}
              </select>
            )}
          </label>
        )}

        {eventType === 'joint' && canUseJoint && (
          <div style={{ marginTop: 12 }}>
            <span style={{ fontSize: 14, fontWeight: 600, color: '#2d3f22' }}>
              Chọn từ 2 cụ trở lên để cúng ghép *
            </span>
            {suggestions.length < 2 ? (
              <p className="prep-empty" style={{ margin: '6px 0 0' }}>Cần ít nhất 2 cụ chưa tạo dịp giỗ trong năm {year}.</p>
            ) : (
              <div className="prep-checklist-box">
                {suggestions.map((s) => (
                  <label key={s.suggestion_key} className="prep-modal__check" style={{ marginTop: 0 }}>
                    <input
                      type="checkbox"
                      checked={selectedKeys.includes(s.suggestion_key)}
                      onChange={() => toggleJointSuggestion(s)}
                    />
                    <span>{s.title} ({s.lunar_text})</span>
                  </label>
                ))}
              </div>
            )}
          </div>
        )}

        <label>
          Tên dịp giỗ *
          <input required maxLength={160} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ví dụ: Giỗ Ông Cố Đoàn Văn An" />
        </label>

        <JournalHint
          familyId={familyId}
          memberIds={
            eventType === 'clan_holiday'
              ? []
              : suggestions
                  .filter((s) => selectedKeys.includes(s.suggestion_key))
                  .flatMap((s) => (s.member_id ? [s.member_id] : []))
          }
          sourceEventId={setupChoice.startsWith('clone:') ? setupChoice.slice(6) : undefined}
        />

        <div className="prep-modal__grid2">
          <label>
            Ngày Chính giỗ (Dương lịch) *
            <input type="date" required value={mainSolarDate} onChange={(e) => setMainSolarDate(e.target.value)} />
          </label>
          <label>
            Nơi tổ chức
            <input value={locationName} onChange={(e) => setLocationName(e.target.value)} placeholder="Nhà thờ họ / Nhà con cháu" />
          </label>
          <label>
            Số mâm cúng (≥ 1)
            <input type="number" min={1} max={30} value={offeringTrays} onChange={(e) => setOfferingTrays(Math.max(1, Number(e.target.value) || 1))} />
          </label>
          <label>
            Số mâm tiệc dự kiến
            <input type="number" min={0} max={100} value={banquetTrays} onChange={(e) => setBanquetTrays(Math.max(0, Number(e.target.value) || 0))} />
          </label>
        </div>

        {pastEvents.length > 0 && (
          <label>
            Khởi tạo danh sách việc cần lo
            <select value={setupChoice} onChange={(e) => setSetupChoice(e.target.value)}>
              <option value="empty">Để trống, tự thêm sau</option>
              {pastEvents.map((pe) => (
                <option key={pe.id} value={`clone:${pe.id}`}>Sao chép từ: {pe.title} ({pe.solar_year})</option>
              ))}
            </select>
          </label>
        )}

        {eventType !== 'clan_holiday' && (
          <label className="prep-modal__check">
            <input type="checkbox" checked={includeFavFoods} onChange={(e) => setIncludeFavFoods(e.target.checked)} />
            <span>Tự động đưa món cụ thích vào thực đơn mâm cúng</span>
          </label>
        )}

        {error && <p className="prep-modal__error" role="alert">{error}</p>}

        <div className="prep-modal__actions">
          <button type="button" disabled={saving} onClick={onClose}>Hủy</button>
          <button type="submit" disabled={saving || (eventType === 'joint' && !canUseJoint)}>
            {saving ? 'Đang tạo…' : 'Tạo kế hoạch'}
          </button>
        </div>
      </form>
    </div>
  )
}