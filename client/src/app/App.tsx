import { useCallback, useEffect, useRef, useState } from 'react'
import AccountsPage from '../features/accounts/AccountsPage'
import ActivateAccountPage from '../features/accounts/ActivateAccountPage'
import '../styles/accounts.css'
import AuthPage from '../features/auth/AuthPage'
import CalendarPage from '../features/calendar/CalendarPage'
import FamilyPage from '../features/family/FamilyPage'
import HomePage from '../features/home/HomePage'
import LandingPage from '../features/landing/LandingPage'
import MemoriesPage from '../features/memories/MemoriesPage'
import PreparationPage from '../features/preparation/PreparationPage'
import type { MemorialEvent } from '../types/app'
import { apiRequest } from '../lib/api'
import { saveFamilyMember, setMemberHidden } from '../data/familyStore'
import type { FamilyMemberDraft, FamilyMemberRecord } from '../data/familyStore'
import { authApi, readInvitation } from '../lib/api'
import type { AuthSession } from '../lib/api'
import type { AppView, UpdateOccasion } from '../types/app'

interface CalendarResult { year: number; events: MemorialEvent[]; warnings: string[] }

const DEFAULT_FAMILY_SLUG = 'ho-doan'

const STATIC_VIEW_PATHS: Partial<Record<AppView, string>> = {
  landing: '/',
  login: '/login',
  home: '/dashboard',
}

const FAMILY_SUB_PATHS: Partial<Record<AppView, string>> = {
  family: 'family',
  calendar: 'calendar',
  preparation: 'preparation',
  memories: 'memories',
  accounts: 'accounts',
}

const PROTECTED_VIEWS = new Set<AppView>(['home', 'family', 'calendar', 'preparation', 'memories', 'accounts'])

function extractFamilySlug(pathname: string): string {
  const match = pathname.match(/^\/dashboard\/([^/]+)\//)
  return match?.[1] || DEFAULT_FAMILY_SLUG
}

function pathForView(view: AppView, currentPathname: string): string {
  const staticPath = STATIC_VIEW_PATHS[view]
  if (staticPath) return staticPath
  const subPath = FAMILY_SUB_PATHS[view]
  if (subPath) return `/dashboard/${extractFamilySlug(currentPathname)}/${subPath}`
  return '/'
}

function viewFromPath(pathname: string): AppView {
  const normalized = pathname.replace(/\/+$/, '') || '/'
  if (normalized === '/') return 'landing'
  if (normalized === '/login') return 'login'
  if (normalized === '/dashboard') return 'home'
  const match = normalized.match(/^\/dashboard\/[^/]+\/(family|calendar|preparation|memories|accounts)$/)
  if (match) return match[1] as AppView
  return 'landing'
}

export default function App() {
  const [invitation, setInvitation] = useState(readInvitation)
  const [view, setView] = useState<AppView>(() => viewFromPath(window.location.pathname))
  const [session, setSession] = useState<AuthSession | null>(null)
  const [checkingSession, setCheckingSession] = useState(true)
  const [authError, setAuthError] = useState('')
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
  const initialInvitation = useRef(invitation)
  const currentSession = useRef(session)
  const currentView = useRef(view)
  const intendedView = useRef<AppView | null>(null)
  const familyLoadedAt = useRef(0)
  currentSession.current = session
  currentView.current = view

  useEffect(() => {
    const onPopState = () => setView(viewFromPath(window.location.pathname))
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  useEffect(() => {
    if (invitation) return
    if (!checkingSession && !session && PROTECTED_VIEWS.has(view)) {
      intendedView.current = view
      setView('login')
      return
    }
    const targetPath = pathForView(view, window.location.pathname)
    if (window.location.pathname !== targetPath) {
      window.history.pushState(null, '', targetPath)
    }
  }, [view, session, checkingSession, invitation])
  const updateOccasion: UpdateOccasion = (id, updater) => setOccasions((items) => items.map((item) => (item.id ?? item.date) === id ? updater(item) : item))

  useEffect(() => {
    if (initialInvitation.current) { window.history.replaceState(null, '', window.location.pathname); setCheckingSession(false); return }
    let active = true
    void authApi.restoreSession().then((restored) => {
      if (!active) return
      setSession(restored)
      if (restored) {
        setView((current) => (current === 'landing' || current === 'login' ? 'home' : current))
      }
      setCheckingSession(false)
    }).catch((error: unknown) => {
      if (!active) return
      setAuthError(error instanceof Error ? error.message : 'Không kiểm tra được phiên đăng nhập.')
      setView('login')
      setCheckingSession(false)
    })
    return () => { active = false }
  }, [])

  const refreshFamily = useCallback(() => {
    if (userId) setFamilyRevision(revision => revision + 1)
  }, [userId])

  useEffect(() => {
    const accountChanged = calendarCache.current?.userId !== userId
    if (accountChanged || !userId) {
      setFamily([]); setFamilyError(''); setOccasions([]); setPreparationId('')
      setCalendarWarnings([]); setCalendarError(''); setCalendarFailed(false); setCalendarLoading(false)
      familyLoadedAt.current = 0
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
        setFamily(result.members); setFamilyError(''); familyLoadedAt.current = Date.now()
        for (const calendar of result.calendars) cache.years.set(calendar.year, calendar)
      }
      const events = Array.from(new Map([...cache.years.values()].flatMap((r) => r.events).map((e) => [e.id, e])).values()).sort((a, b) => a.date.localeCompare(b.date))
      setOccasions((old) => events.map((e) => { const previous = old.find((p) => p.id === e.id); return previous ? { ...e, tasks: previous.tasks, households: previous.households } : e }))
      setCalendarWarnings(Array.from(new Set(years.flatMap(year => cache.years.get(year)?.warnings ?? []))))
    }).catch((error: unknown) => { if (active && calendarCache.current === cache) { setCalendarFailed(true); setCalendarError(error instanceof Error ? error.message : 'Không tải được lịch giỗ.'); if (invalidated) setFamilyError('Chưa tải được gia phả và lịch giỗ mới nhất. Vui lòng tải lại trang.') } }).finally(() => { if (active && calendarCache.current === cache) setCalendarLoading(false) })
    return () => { active = false }
  }, [userId, familyRevision, calendarYear])

  useEffect(() => {
    if (userId && view === 'family' && familyLoadedAt.current > 0 && Date.now() - familyLoadedAt.current >= 120000) {
      refreshFamily()
    }
  }, [userId, view, refreshFamily])

  const refreshPermissions = async () => {
    const restored = await authApi.restoreSession()
    const roleChanged = restored?.user.role !== currentSession.current?.user.role
    setSession(restored)
    if (restored?.user.role !== 'Admin') setView((current) => current === 'accounts' ? 'home' : current)
    if (roleChanged) { setFamily([]); setOccasions([]); setCalendarWarnings([]); if (restored) refreshFamily() }
  }
  useEffect(() => {
    if (!userId) return
    let active = true
    let inFlight = false
    let lastCheck = Date.now()
    const refresh = () => {
      if (document.hidden || inFlight || Date.now() - lastCheck < 10000) return
      lastCheck = Date.now(); inFlight = true
      void authApi.restoreSession().then((restored) => {
        if (!active || currentSession.current?.user.id !== userId) return
        const roleChanged = restored?.user.role !== currentSession.current.user.role
        setSession(restored)
        if (restored?.user.role !== 'Admin') setView((current) => current === 'accounts' ? 'home' : current)
        if (roleChanged) { setFamily([]); setOccasions([]); setCalendarWarnings([]) }
        if (restored && (roleChanged || (currentView.current === 'family' && familyLoadedAt.current > 0 && Date.now() - familyLoadedAt.current >= 120000))) refreshFamily()
      }).catch(() => {}).finally(() => { inFlight = false })
    }
    const ended = (event: Event) => { currentSession.current = null; setSession(null); setFamily([]); setView('login'); setAuthError((event as CustomEvent<string>).detail) }
    const visible = () => { if (!document.hidden) refresh() }
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', visible)
    window.addEventListener('huong-hoa-session-ended', ended)
    const timer = window.setInterval(refresh, 30000)
    return () => { active = false; window.clearInterval(timer); window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', visible); window.removeEventListener('huong-hoa-session-ended', ended) }
  }, [userId, refreshFamily])

  const submitAuth = async (email: string, password: string) => {
    setAuthError('')
    try {
      const result = await authApi.login(email, password)
      setSession(result)
      const nextView = intendedView.current ?? 'home'
      intendedView.current = null
      setView(nextView)
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Không kết nối được tới máy chủ backend.')
    }
  }

  const logout = async () => {
    try {
      await authApi.logout()
      setView('landing')
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Chưa thu hồi được đầy đủ phiên đăng nhập.')
      setView('login')
    } finally {
      setFamily([])
      setOccasions([])
      setFamilyError(''); setPreparationId(''); calendarCache.current = null; familyLoadedAt.current = 0
      setCalendarWarnings([]); setCalendarError(''); setCalendarFailed(false); setCalendarLoading(false)
      setCalendarYear(new Date().getFullYear())
      currentSession.current = null
      setSession(null)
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

  if (invitation) return <ActivateAccountPage invitation={invitation} onComplete={(result) => { setSession(result); setInvitation(null); setView('home') }} onCancel={() => { authApi.clearSession(); currentSession.current = null; setSession(null); setFamily([]); setInvitation(null); setAuthError(''); setView('login') }} />
  if (checkingSession) return <main style={{ padding: 32 }}>Đang kiểm tra phiên đăng nhập…</main>
  if (view === 'login') {
    return <AuthPage onHome={() => setView('landing')} onSubmit={submitAuth} error={authError} />
  }
  if (!session) return <LandingPage onLogin={() => { setAuthError(''); setView('login') }} />
  if (view === 'accounts') return session.user.role === 'Admin' ? <AccountsPage user={session.user} onNavigate={setView} onLogout={() => { void logout() }} onPermissionsChanged={refreshPermissions} /> : <main>Bạn không có quyền quản trị tài khoản. <button type="button" onClick={() => setView('home')}>Về trang chủ</button></main>
  const calendarStatus = (calendarLoading || calendarError || calendarWarnings.length > 0) && <aside aria-label="Thông báo lịch giỗ">
    {calendarLoading ? <span role="status">Đang tải lịch giỗ…</span> : calendarError ? <span role="alert">{calendarError}</span> : <details>
      <summary>{calendarWarnings.length} hồ sơ cần bổ sung thông tin lịch giỗ — xem chi tiết</summary>
      <ul>{calendarWarnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>
      <button type="button" onClick={() => setView('family')}>Mở gia phả để bổ sung</button>
    </details>}
  </aside>
  if (view === 'home') return <HomePage user={session.user} calendarState={calendarLoading ? 'loading' : calendarFailed ? 'error' : 'ready'} onPlan={openPlan} occasions={occasions} onUpdateOccasion={updateOccasion} onNavigate={setView} onLogout={() => { void logout() }} />
  if (view === 'calendar') return <CalendarPage user={session.user} status={calendarStatus} onPlan={openPlan} onYearChange={setCalendarYear} occasions={occasions} onNavigate={setView} onLogout={() => { void logout() }} />
  if (view === 'preparation') return <PreparationPage user={session.user} initialId={preparationId} occasions={occasions} onUpdateOccasion={updateOccasion} onNavigate={setView} onLogout={() => { void logout() }} />
  if (view === 'family') return <FamilyPage user={session.user} members={family} error={familyError} onSaveMember={saveMember} onToggleHidden={toggleMemberHidden} onNavigate={setView} onLogout={() => { void logout() }} />
  if (view === 'memories') return <MemoriesPage user={session.user} occasions={occasions} onNavigate={setView} onLogout={() => { void logout() }} />
  return <LandingPage onLogin={() => setView('login')} />
}
