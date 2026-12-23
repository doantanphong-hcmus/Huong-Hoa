import { useCallback, useEffect, useMemo, useState } from 'react'
import AppHeader from '../../components/AppHeader'
import type { AuthUser } from '../../lib/api'
import {
  v2EventsApi,
  type V2EventDetailResponse,
  type V2EventSuggestion,
  type V2EventSummary,
} from '../../lib/v2Api'
import type { MemorialEvent, Navigate, UpdateOccasion } from '../../types/app'
import CreateEventModal from './CreateEventModal'
import EventDetailView from './EventDetailView'

interface PreparationPageProps {
  user: AuthUser
  initialId: string
  onSelectEvent?: (eventId: string) => void
  occasions: MemorialEvent[]
  onUpdateOccasion: UpdateOccasion
  onNavigate: Navigate
  onLogout: () => void
}

type HubTab = 'active' | 'suggestions' | 'history'

const STATUS_TEXT: Record<V2EventSummary['status'], string> = {
  planned: 'Lên kế hoạch',
  preparing: 'Đang chuẩn bị',
  completed: 'Đã hoàn tất',
  postponed: 'Tạm hoãn',
  cancelled: 'Đã hủy',
}

function formatDayMonth(iso: string): string {
  const parts = iso.split('-')
  if (parts.length !== 3) return iso
  return `${parts[2]}/${parts[1]}`
}

function daysUntil(iso: string): number {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const target = new Date(`${iso}T00:00:00`)
  return Math.round((target.getTime() - today.getTime()) / (24 * 60 * 60 * 1000))
}

function countdownText(iso: string): { text: string; urgent: boolean } {
  const diff = daysUntil(iso)
  if (diff === 0) return { text: 'Hôm nay', urgent: true }
  if (diff > 0 && diff <= 14) return { text: `Còn ${diff} ngày`, urgent: true }
  if (diff > 14) return { text: `Còn ${diff} ngày`, urgent: false }
  return { text: `Đã qua ${Math.abs(diff)} ngày`, urgent: false }
}

export default function PreparationPage({
  user,
  initialId,
  onSelectEvent,
  occasions,
  onNavigate,
  onLogout,
}: PreparationPageProps) {
  const familyId = user.family_owner_id ?? ''
  const currentYear = new Date().getFullYear()
  const [year, setYear] = useState(currentYear)
  const [hubTab, setHubTab] = useState<HubTab>('active')

  const [events, setEvents] = useState<V2EventSummary[]>([])
  const [suggestions, setSuggestions] = useState<V2EventSuggestion[]>([])
  const [pastEvents, setPastEvents] = useState<Array<{ id: string; title: string; solar_year: number; main_solar_date: string }>>([])
  const [canEdit, setCanEdit] = useState(user.role === 'Admin')
  const [features, setFeatures] = useState<Record<string, boolean>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [selectedEventId, setSelectedEventId] = useState<string | null>(null)
  const [detail, setDetail] = useState<V2EventDetailResponse | null>(null)
  const [loadingDetail, setLoadingDetail] = useState(false)

  const [createModalOpen, setCreateModalOpen] = useState(false)
  const [prefillSuggestion, setPrefillSuggestion] = useState<V2EventSuggestion | null>(null)
  const [handledInitialId, setHandledInitialId] = useState('')

  useEffect(() => {
    document.documentElement.classList.add('home-is-open')
    window.scrollTo(0, 0)
    return () => { document.documentElement.classList.remove('home-is-open') }
  }, [])

  const loadHub = useCallback(async (targetYear: number) => {
    if (!familyId) return
    setLoading(true)
    setError('')
    try {
      const listRes = await v2EventsApi.list(familyId, targetYear)
      setEvents(listRes.events)
      setSuggestions(listRes.suggestions)
      setPastEvents(listRes.past_events)
      setCanEdit(listRes.can_edit)
      setFeatures(listRes.features)
      const activeCount = listRes.events.filter((e) => e.status !== 'completed' && e.status !== 'cancelled').length
      if (activeCount === 0 && listRes.suggestions.length > 0) {
        setHubTab((cur) => (cur === 'active' ? 'suggestions' : cur))
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Chưa tải được danh sách lễ giỗ.')
    } finally {
      setLoading(false)
    }
  }, [familyId])

  useEffect(() => {
    void loadHub(year)
  }, [loadHub, year])

  const openEventDetail = useCallback(async (eventId: string) => {
    if (!familyId) return
    setSelectedEventId(eventId)
    onSelectEvent?.(eventId)
    setLoadingDetail(true)
    setError('')
    try {
      const res = await v2EventsApi.getDetail(familyId, eventId)
      setDetail(res)
      window.scrollTo(0, 0)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Chưa tải được chi tiết dịp giỗ.')
      setSelectedEventId(null)
      onSelectEvent?.('')
    } finally {
      setLoadingDetail(false)
    }
  }, [familyId, onSelectEvent])

  useEffect(() => {
    if (!initialId) {
      setSelectedEventId(null)
      setDetail(null)
      setHandledInitialId('')
      return
    }
    if (initialId === handledInitialId) return
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(initialId)
    if (isUuid) {
      setHandledInitialId(initialId)
      void openEventDetail(initialId)
      return
    }
    if (loading) return
    setHandledInitialId(initialId)
    const matchedSuggestion = suggestions.find((s) => s.suggestion_key === initialId)
    if (matchedSuggestion && canEdit) {
      setPrefillSuggestion(matchedSuggestion)
      setCreateModalOpen(true)
    }
  }, [initialId, handledInitialId, loading, suggestions, canEdit, openEventDetail])

  const activeEvents = useMemo(
    () => events.filter((e) => e.status === 'planned' || e.status === 'preparing' || e.status === 'postponed'),
    [events],
  )
  const historyEvents = useMemo(
    () => events.filter((e) => e.status === 'completed' || e.status === 'cancelled'),
    [events],
  )

  return (
    <div className="prep-page">
      <div className="prep-stage">
        <div className="prep-canvas">
          <AppHeader
            active="preparation"
            user={user}
            occasions={occasions}
            onNavigate={onNavigate}
            onLogout={onLogout}
          />

          <main className="prep-content">
            {selectedEventId ? (
              loadingDetail || !detail ? (
                <p className="prep-status" role="status">Đang mở chi tiết lễ giỗ…</p>
              ) : (
                <EventDetailView
                  familyId={familyId}
                  user={user}
                  detail={detail}
                  onBack={() => {
                    setSelectedEventId(null)
                    setDetail(null)
                    onSelectEvent?.('')
                    void loadHub(year)
                  }}
                  onRefresh={async () => {
                    const res = await v2EventsApi.getDetail(familyId, detail.event.id)
                    setDetail(res)
                  }}
                  onUpgrade={() => onNavigate('billing')}
                  onDeleted={() => {
                    setSelectedEventId(null)
                    setDetail(null)
                    onSelectEvent?.('')
                    void loadHub(year)
                  }}
                />
              )
            ) : (
              <>
                <div className="prep-title-row">
                  <div>
                    <p className="prep-eyebrow">KẾ HOẠCH LỄ GIỖ GIA ĐÌNH</p>
                    <h1>Chuẩn bị lễ</h1>
                  </div>
                  <div className="prep-header-actions">
                    <select
                      aria-label="Chọn năm"
                      className="prep-year-select"
                      value={year}
                      onChange={(e) => setYear(Number(e.target.value))}
                    >
                      {[currentYear - 1, currentYear, currentYear + 1, currentYear + 2].map((y) => (
                        <option key={y} value={y}>Năm {y}</option>
                      ))}
                    </select>
                    {canEdit && (
                      <button
                        type="button"
                        className="prep-btn-primary"
                        onClick={() => { setPrefillSuggestion(null); setCreateModalOpen(true) }}
                      >
                        + Tạo dịp giỗ
                      </button>
                    )}
                  </div>
                </div>

                {error && (
                  <p className="prep-alert" role="alert">
                    <span>{error}</span>
                    <button type="button" onClick={() => setError('')} aria-label="Đóng">×</button>
                  </p>
                )}

                <div className="prep-tabs" role="tablist">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={hubTab === 'active'}
                    className={hubTab === 'active' ? 'is-active' : ''}
                    onClick={() => setHubTab('active')}
                  >
                    Đang lo ({activeEvents.length})
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={hubTab === 'suggestions'}
                    className={hubTab === 'suggestions' ? 'is-active' : ''}
                    onClick={() => setHubTab('suggestions')}
                  >
                    Gợi ý năm {year} ({suggestions.length})
                  </button>
                  {historyEvents.length > 0 && (
                    <button
                      type="button"
                      role="tab"
                      aria-selected={hubTab === 'history'}
                      className={hubTab === 'history' ? 'is-active' : ''}
                      onClick={() => setHubTab('history')}
                    >
                      Đã hoàn tất ({historyEvents.length})
                    </button>
                  )}
                </div>

                {loading ? (
                  <p className="prep-status" style={{ marginTop: 20 }}>Đang tải danh sách lễ giỗ năm {year}…</p>
                ) : (
                  <>
                    {hubTab === 'active' && (
                      activeEvents.length === 0 ? (
                        <div className="prep-panel">
                          <p className="prep-empty">
                            Chưa có dịp giỗ nào đang chuẩn bị trong năm {year}.
                            {suggestions.length > 0 ? ` Có ${suggestions.length} ngày giỗ gợi ý từ gia phả đang chờ khởi tạo.` : ''}
                          </p>
                          {suggestions.length > 0 && (
                            <button
                              type="button"
                              className="prep-btn-secondary"
                              onClick={() => setHubTab('suggestions')}
                            >
                              Xem gợi ý năm {year}
                            </button>
                          )}
                        </div>
                      ) : (
                        <div className="prep-event-list">
                          {activeEvents.map((ev) => {
                            const cd = countdownText(ev.main_solar_date)
                            const meta = [
                              `${ev.task_summary.done}/${ev.task_summary.total} việc`,
                              `${ev.rsvp_summary.confirmed_guests} khách về`,
                              `${ev.offering_trays} mâm cúng` + (ev.banquet_trays > 0 ? `, đã đặt ${ev.banquet_trays} mâm tiệc` : ''),
                              ev.location_name || '',
                            ].filter(Boolean).join(' · ')
                            const lunarShort = ev.lunar_day && ev.lunar_month
                              ? `${ev.lunar_day}/${ev.lunar_month}${ev.is_lunar_leap ? ' N' : ''} ÂL`
                              : `Năm ${ev.lunar_year}`

                            return (
                              <div
                                key={ev.id}
                                role="button"
                                tabIndex={0}
                                className="prep-event-row is-clickable"
                                onClick={() => void openEventDetail(ev.id)}
                                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); void openEventDetail(ev.id) } }}
                              >
                                <div className="prep-date-col">
                                  <strong>{formatDayMonth(ev.main_solar_date)}</strong>
                                  <span>{lunarShort}</span>
                                </div>
                                <div className="prep-event-main">
                                  <div className="prep-event-title-line">
                                    <h2>{ev.title}</h2>
                                    {ev.event_type === 'joint' && <span className="prep-kind-tag">· Giỗ ghép</span>}
                                    {ev.event_type === 'clan_holiday' && <span className="prep-kind-tag">· Lễ chung họ</span>}
                                  </div>
                                  <p className="prep-event-meta">{meta}</p>
                                </div>
                                <div className="prep-event-right">
                                  <span className={`prep-status-text ${cd.urgent ? 'is-urgent' : 'is-active'}`}>
                                    {cd.text} · {STATUS_TEXT[ev.status]}
                                  </span>
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      )
                    )}

                    {hubTab === 'suggestions' && (
                      suggestions.length === 0 ? (
                        <p className="prep-empty" style={{ marginTop: 20 }}>
                          Tất cả ngày giỗ gợi ý trong năm {year} đã được khởi tạo kế hoạch.
                        </p>
                      ) : (
                        <div className="prep-event-list">
                          {suggestions.map((s) => {
                            const cd = countdownText(s.main_solar_date)
                            const lunarShort = s.lunar_day && s.lunar_month
                              ? `${s.lunar_day}/${s.lunar_month}${s.is_lunar_leap ? ' N' : ''} ÂL`
                              : ''
                            return (
                              <div key={s.suggestion_key} className="prep-event-row">
                                <div className="prep-date-col">
                                  <strong>{formatDayMonth(s.main_solar_date)}</strong>
                                  <span>{lunarShort}</span>
                                </div>
                                <div className="prep-event-main">
                                  <div className="prep-event-title-line">
                                    <h2>{s.title}</h2>
                                    <span className="prep-kind-tag">· {s.kind_label}</span>
                                  </div>
                                  <p className="prep-event-meta">
                                    {s.lunar_text} · Tiên thường {formatDayMonth(s.eve_solar_date)}
                                    {s.note ? ` · ${s.note}` : ''}
                                  </p>
                                </div>
                                <div className="prep-event-right">
                                  <span className="prep-status-text">{cd.text}</span>
                                  {canEdit && (
                                    <button
                                      type="button"
                                      className="prep-btn-primary prep-btn-sm"
                                      onClick={() => { setPrefillSuggestion(s); setCreateModalOpen(true) }}
                                    >
                                      Lập kế hoạch
                                    </button>
                                  )}
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      )
                    )}

                    {hubTab === 'history' && (
                      <div className="prep-event-list">
                        {historyEvents.map((ev) => (
                          <div
                            key={ev.id}
                            role="button"
                            tabIndex={0}
                            className="prep-event-row is-clickable"
                            onClick={() => void openEventDetail(ev.id)}
                            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); void openEventDetail(ev.id) } }}
                          >
                            <div className="prep-date-col">
                              <strong>{formatDayMonth(ev.main_solar_date)}</strong>
                              <span>{ev.solar_year}</span>
                            </div>
                            <div className="prep-event-main">
                              <h2>{ev.title}</h2>
                              <p className="prep-event-meta">
                                {ev.task_summary.done}/{ev.task_summary.total} việc · {ev.rsvp_summary.confirmed_guests} khách · {ev.memory_count} ký ức
                              </p>
                            </div>
                            <div className="prep-event-right">
                              <span className="prep-status-text">{STATUS_TEXT[ev.status]}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </>
            )}
          </main>
        </div>
      </div>

      {createModalOpen && familyId && (
        <CreateEventModal
          familyId={familyId}
          year={year}
          suggestions={suggestions}
          pastEvents={pastEvents}
          canUseJoint={Boolean(features.joint_memorials)}
          initialSuggestion={prefillSuggestion}
          onClose={() => { setCreateModalOpen(false); setPrefillSuggestion(null) }}
          onUpgrade={() => { setCreateModalOpen(false); onNavigate('billing') }}
          onCreated={(createdDetail) => {
            setCreateModalOpen(false)
            setPrefillSuggestion(null)
            setDetail(createdDetail)
            setSelectedEventId(createdDetail.event.id)
            onSelectEvent?.(createdDetail.event.id)
          }}
        />
      )}
    </div>
  )
}
