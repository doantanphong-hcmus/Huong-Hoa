import { useEffect, useRef, useState } from 'react'
import AuthPage from '../features/auth/AuthPage'
import CalendarPage from '../features/calendar/CalendarPage'
import FamilyPage from '../features/family/FamilyPage'
import HomePage from '../features/home/HomePage'
import LandingPage from '../features/landing/LandingPage'
import PreparationPage from '../features/preparation/PreparationPage'
import type { MemorialEvent } from '../types/app'
import { apiRequest } from '../lib/api'
import { saveFamilyMember, setMemberHidden } from '../data/familyStore'
import type { FamilyMemberDraft, FamilyMemberRecord } from '../data/familyStore'
import { authApi } from '../lib/api'
import type { AuthSession } from '../lib/api'
import type { AppView, UpdateOccasion } from '../types/app'

interface CalendarResult { year: number; events: MemorialEvent[]; warnings: string[] }

export default function App() {
  const [view, setView] = useState<AppView>('landing')
  const [session, setSession] = useState<AuthSession | null>(null)
  const [checkingSession, setCheckingSession] = useState(true)
  const [authError, setAuthError] = useState('')
  const [authNotice, setAuthNotice] = useState('')
  const [family, setFamily] = useState<FamilyMemberRecord[]>([])
  const [familyError, setFamilyError] = useState('')
  const [occasions, setOccasions] = useState<MemorialEvent[]>([])
  const [preparationId, setPreparationId] = useState('')
  const openPlan = (id: string) => { setPreparationId(id); setView('preparation') }
  const [calendarYear, setCalendarYear] = useState(new Date().getFullYear())
  const [calendarError, setCalendarError] = useState('')
  const [calendarWarnings, setCalendarWarnings] = useState<string[]>([])
  const [calendarLoading, setCalendarLoading] = useState(false)
  const [calendarFailed, setCalendarFailed] = useState(false)
  const [familyRevision, setFamilyRevision] = useState(0)
  const calendarCache = useRef<{ userId: string; revision: number; years: Map<number, CalendarResult> } | null>(null)
  const userId = session?.user.id
  const updateOccasion: UpdateOccasion = (id, updater) => setOccasions((items) => items.map((item) => (item.id ?? item.date) === id ? updater(item) : item))

  useEffect(() => {
    let active = true
    void authApi.restoreSession().then((restored) => {
      if (!active) return
      setSession(restored)
      if (restored) setView('home')
      setCheckingSession(false)
    }).catch((error: unknown) => {
      if (!active) return
      setAuthError(error instanceof Error ? error.message : 'Không kiểm tra được phiên đăng nhập.')
      setCheckingSession(false)
    })
    return () => { active = false }
  }, [])

  useEffect(() => {
    const accountChanged = calendarCache.current?.userId !== userId
    if (accountChanged || !userId) {
      setFamily([]); setFamilyError(''); setOccasions([]); setPreparationId('')
      setCalendarWarnings([]); setCalendarError(''); setCalendarFailed(false); setCalendarLoading(false)
    }
    if (!userId) { calendarCache.current = null; return }
    const invalidated = accountChanged || calendarCache.current?.revision !== familyRevision
    const cache = !invalidated && calendarCache.current ? calendarCache.current : { userId, revision: familyRevision, years: new Map<number, CalendarResult>() }
    calendarCache.current = cache
    let active = true
    setCalendarFailed(false)
    setCalendarError('')
    const years = Array.from(new Set([calendarYear, new Date().getFullYear(), new Date().getFullYear() + 1]))
    const missing = years.filter(year => !cache.years.has(year))
    setCalendarLoading(missing.length > 0)
    const request = missing.length ? apiRequest<{ members: FamilyMemberRecord[]; calendars: CalendarResult[] }>(`/api/family/memorials?years=${missing.join(',')}`) : Promise.resolve(null)
    void request.then((result) => {
      if (!active || calendarCache.current !== cache) return
      if (result) {
        setFamily(result.members); setFamilyError('')
        for (const calendar of result.calendars) cache.years.set(calendar.year, calendar)
      }
      const events = Array.from(new Map([...cache.years.values()].flatMap((r) => r.events).map((e) => [e.id, e])).values()).sort((a, b) => a.date.localeCompare(b.date))
      setOccasions((old) => events.map((e) => { const previous = old.find((p) => p.id === e.id); return previous ? { ...e, tasks: previous.tasks, households: previous.households } : e }))
      setCalendarWarnings(Array.from(new Set(years.flatMap(year => cache.years.get(year)?.warnings ?? []))))
    }).catch((error: unknown) => { if (active && calendarCache.current === cache) { setCalendarFailed(true); setCalendarError(error instanceof Error ? error.message : 'Không tải được lịch giỗ.'); if (invalidated) setFamilyError('Chưa tải được gia phả và lịch giỗ mới nhất. Vui lòng tải lại trang.') } }).finally(() => { if (active && calendarCache.current === cache) setCalendarLoading(false) })
    return () => { active = false }
  }, [userId, familyRevision, calendarYear])

  const submitAuth = async (email: string, password: string, name: string) => {
    setAuthError('')
    setAuthNotice('')
    try {
      if (view === 'register') {
        const result = await authApi.register(email, password, name)
        if (result.session) { setSession(result.session); setView('home') }
        else setAuthNotice('Hãy kiểm tra email để xác nhận tài khoản, rồi đăng nhập.')
        return
      }
      const result = await authApi.login(email, password)
      setSession(result)
      setView('home')
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Không kết nối được tới máy chủ backend.')
    }
  }

  const logout = async () => {
    try {
      await authApi.logout()
    } catch (error) {
      setFamilyError(error instanceof Error ? error.message : 'Không thể đăng xuất.')
    } finally {
      setOccasions([])
      setFamily([])
      setFamilyError(''); setPreparationId(''); calendarCache.current = null
      setCalendarWarnings([]); setCalendarError(''); setCalendarFailed(false); setCalendarLoading(false)
      setCalendarYear(new Date().getFullYear())
      setSession(null)
      setView('landing')
    }
  }

  const saveMember = async (member: FamilyMemberDraft) => {
    const id = await saveFamilyMember(member)
    setFamilyRevision(revision => revision + 1)
    return id
  }

  const toggleMemberHidden = async (memberId: string, hidden: boolean) => {
    await setMemberHidden(memberId, hidden)
    setFamilyRevision(revision => revision + 1)
  }

  if (checkingSession) return <main style={{ padding: 32 }}>Đang kiểm tra phiên đăng nhập…</main>
  if (!session && view !== 'login' && view !== 'register') return <LandingPage onLogin={() => { setAuthError(''); setAuthNotice(''); setView('login') }} />
  if (view === 'login' || view === 'register') {
    return <AuthPage mode={view} onHome={() => setView('landing')} onSwitch={() => { setAuthError(''); setAuthNotice(''); setView(view === 'login' ? 'register' : 'login') }} onSubmit={submitAuth} error={authError} notice={authNotice} />
  }
  const calendarStatus = (calendarLoading || calendarError || calendarWarnings.length > 0) && <aside aria-label="Thông báo lịch giỗ">
    {calendarLoading ? <span role="status">Đang tải lịch giỗ…</span> : calendarError ? <span role="alert">{calendarError}</span> : <details>
      <summary>{calendarWarnings.length} hồ sơ cần bổ sung thông tin lịch giỗ — xem chi tiết</summary>
      <ul>{calendarWarnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>
      <button type="button" onClick={() => setView('family')}>Mở gia phả để bổ sung</button>
    </details>}
  </aside>
  if (view === 'home') return <HomePage calendarState={calendarLoading ? 'loading' : calendarFailed ? 'error' : 'ready'} onPlan={openPlan} occasions={occasions} onUpdateOccasion={updateOccasion} onNavigate={setView} onLogout={() => { void logout() }} />
  if (view === 'calendar') return <CalendarPage status={calendarStatus} onPlan={openPlan} onYearChange={setCalendarYear} occasions={occasions} onNavigate={setView} onLogout={() => { void logout() }} />
  if (view === 'preparation') return <PreparationPage initialId={preparationId} occasions={occasions} onUpdateOccasion={updateOccasion} onNavigate={setView} onLogout={() => { void logout() }} />
  if (view === 'family') return <FamilyPage members={family} error={familyError} isAdmin onSaveMember={saveMember} onToggleHidden={toggleMemberHidden} onNavigate={setView} onLogout={() => { void logout() }} />
  return <LandingPage onLogin={() => setView('login')} />
}
