import { useCallback, useEffect, useRef, useState } from 'react'
import AccountsPage from '../features/accounts/AccountsPage'
import '../styles/accounts.css'
import AuthPage from '../features/auth/AuthPage'
import ChangePasswordPage from '../features/auth/ChangePasswordPage'
import FamilyPicker from '../features/auth/FamilyPicker'
import PurchasePage from '../features/plans/PurchasePage'
import ServicesPage from '../features/plans/ServicesPage'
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
import { authApi } from '../lib/api'
import type { AuthSession, PlanId } from '../lib/api'
import type { AppView, UpdateOccasion } from '../types/app'

interface CalendarResult { year: number; events: MemorialEvent[]; warnings: string[] }
// Dữ liệu gia phả gắn với cặp (người dùng, gia phả đang mở): đổi gia phả thì tải lại từ đầu.
const familyScope = (session: AuthSession | null) => session?.user.family_owner_id ? `${session.user.id}:${session.user.family_owner_id}` : undefined

const DEFAULT_FAMILY_SLUG = 'ho-doan'

function slugifyFamilyName(name?: string): string {
  if (!name?.trim()) return ''
  return name
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

const STATIC_VIEW_PATHS: Partial<Record<AppView, string>> = {
  landing: '/',
  login: '/login',
  services: '/services',
  purchase: '/purchase',
  changePassword: '/change-password',
  pickFamily: '/families',
  home: '/dashboard',
}

const FAMILY_SUB_PATHS: Partial<Record<AppView, string>> = {
  family: 'family',
  calendar: 'calendar',
  preparation: 'preparation',
  memories: 'memories',
  accounts: 'accounts',
}

const PROTECTED_VIEWS = new Set<AppView>(['changePassword', 'pickFamily', 'home', 'family', 'calendar', 'preparation', 'memories', 'accounts'])

function extractFamilySlug(pathname: string, session: AuthSession | null): string {
  const fromName = slugifyFamilyName(session?.user.family_name)
  if (fromName) return fromName
  const fromOwner = session?.user.family_owner_id?.trim()
  if (fromOwner) return fromOwner.slice(0, 8)
  const match = pathname.match(/^\/dashboard\/([^/]+)\//)
  return match?.[1] || DEFAULT_FAMILY_SLUG
}

function pathForView(view: AppView, currentPathname: string, session: AuthSession | null): string {
  const staticPath = STATIC_VIEW_PATHS[view]
  if (staticPath) return staticPath
  const subPath = FAMILY_SUB_PATHS[view]
  if (subPath) return `/dashboard/${extractFamilySlug(currentPathname, session)}/${subPath}`
  return '/'
}

function viewFromPath(pathname: string): AppView {
  const normalized = pathname.replace(/\/+$/, '') || '/'
  if (normalized === '/') return 'landing'
  if (normalized === '/login') return 'login'
  if (normalized === '/services') return 'services'
  if (normalized === '/purchase') return 'purchase'
  if (normalized === '/change-password') return 'changePassword'
  if (normalized === '/families') return 'pickFamily'
  if (normalized === '/dashboard') return 'home'
  const match = normalized.match(/^\/dashboard\/[^/]+\/(family|calendar|preparation|memories|accounts)$/)
  if (match) return match[1] as AppView
  return 'landing'
}

export default function App() {
  const [purchasePlan, setPurchasePlan] = useState<PlanId | null>(null)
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
  const userId = familyScope(session)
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
    if (!checkingSession && !session && PROTECTED_VIEWS.has(view)) {
      intendedView.current = view
      setView('login')
      return
    }
    const targetPath = pathForView(view, window.location.pathname, session)
    if (window.location.pathname !== targetPath) {
      window.history.pushState(null, '', targetPath)
    }
  }, [view, session, checkingSession])
  const updateOccasion: UpdateOccasion = useCallback((id, updater) => {
    setOccasions((items) => items.map((item) => (item.id ?? item.date) === id ? updater(item) : item))
    if (calendarCache.current) {
      for (const [year, calendar] of calendarCache.current.years.entries()) {
        let changed = false
        const nextEvents = calendar.events.map((item) => {
          if ((item.id ?? item.date) !== id) return item
          changed = true
          return updater(item)
        })
        if (changed) {
          calendarCache.current.years.set(year, { ...calendar, events: nextEvents })
        }
      }
    }
  }, [])

  useEffect(() => {
    const stored = authApi.storedSession()
    if (!stored) { setCheckingSession(false); return }
    if (stored.user.must_change_password || !authApi.activeFamily()) {
      setSession(stored); setView(stored.user.must_change_password ? 'changePassword' : 'pickFamily'); setCheckingSession(false); return
    }
    let active = true
    void authApi.restoreSession().then((restored) => {
      if (!active) return
      setSession(restored)
      if (restored) {
        const nextView = intendedView.current ?? 'home'
        intendedView.current = null
        setView((current) => (current === 'landing' || current === 'login' ? nextView : current))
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
      setOccasions(events)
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
        if (!active || familyScope(currentSession.current) !== userId) return
        const roleChanged = restored?.user.role !== currentSession.current?.user.role
        setSession(restored)
        if (restored?.user.role !== 'Admin') setView((current) => current === 'accounts' ? 'home' : current)
        if (roleChanged) { setFamily([]); setOccasions([]); setCalendarWarnings([]) }
        if (restored && (roleChanged || (currentView.current === 'family' && familyLoadedAt.current > 0 && Date.now() - familyLoadedAt.current >= 120000))) refreshFamily()
      }).catch(() => {}).finally(() => { inFlight = false })
    }
    const visible = () => { if (!document.hidden) refresh() }
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', visible)
    const timer = window.setInterval(refresh, 30000)
    return () => { active = false; window.clearInterval(timer); window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', visible) }
  }, [userId, refreshFamily])

  // Phiên hết hạn có thể xảy ra cả lúc đang ở màn chọn gia phả hay đổi mật khẩu.
  useEffect(() => {
    const ended = (event: Event) => { currentSession.current = null; setSession(null); setFamily([]); setView('login'); setAuthError((event as CustomEvent<string>).detail) }
    window.addEventListener('huong-hoa-session-ended', ended)
    return () => window.removeEventListener('huong-hoa-session-ended', ended)
  }, [])

  const showPasswordChange = useCallback(() => setView('changePassword'), [])
  const pickFamily = async (familyId: string) => {
    const opened = await authApi.selectFamily(familyId)
    currentSession.current = opened
    setSession(opened)
    const nextView = intendedView.current ?? 'home'
    intendedView.current = null
    setView(opened ? nextView : 'login')
  }

  const submitAuth = async (email: string, password: string) => {
    setAuthError('')
    try {
      const result = await authApi.login(email, password)
      setSession(result)
      setView(result.user.must_change_password ? 'changePassword' : 'pickFamily')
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

  if (checkingSession) return <main style={{ padding: 32 }}>Đang kiểm tra phiên đăng nhập…</main>
  if (view === 'login') {
    return <AuthPage onHome={() => setView('landing')} onServices={() => setView('services')} onSubmit={submitAuth} error={authError} />
  }
  const openLogin = () => { setAuthError(''); setView(session ? 'pickFamily' : 'login') }
  const buy = (plan: PlanId | null) => { setPurchasePlan(plan); setView('purchase') }
  if (view === 'services') return <ServicesPage onHome={() => setView(session ? 'pickFamily' : 'landing')} onLogin={openLogin} onBuy={buy} />
  if (view === 'purchase') return <PurchasePage key={purchasePlan ?? 'any'} initialPlan={purchasePlan} lockedEmail={session?.user.email} onHome={() => setView(session ? 'pickFamily' : 'landing')} onServices={() => setView('services')} onLogin={() => { setAuthError(''); setView('login') }} />
  if (!session) return <LandingPage onLogin={openLogin} onServices={() => setView('services')} onBuy={() => buy(null)} />
  if (view === 'changePassword' || session.user.must_change_password) return <ChangePasswordPage user={session.user} onDone={(updated) => { const nextSession = updated ?? currentSession.current; if (updated) { currentSession.current = updated; setSession(updated) } setView(nextSession?.user.role ? 'home' : 'pickFamily') }} onCancel={session.user.role ? () => setView('home') : undefined} onLogout={() => { void logout() }} />
  if (view === 'pickFamily' || !session.user.role) return <FamilyPicker user={session.user} onPick={pickFamily} onPasswordRequired={showPasswordChange} onServices={() => setView('services')} onLogout={() => { void logout() }} />
  if (view === 'accounts') return session.user.role === 'Admin' ? <AccountsPage user={session.user} occasions={occasions} onNavigate={setView} onLogout={() => { void logout() }} onPermissionsChanged={refreshPermissions} /> : <main>Bạn không có quyền quản trị tài khoản. <button type="button" onClick={() => setView('home')}>Về trang chủ</button></main>
  const calendarStatus = (calendarLoading || calendarError || calendarWarnings.length > 0) && <aside aria-label="Thông báo lịch giỗ">
    {calendarLoading ? <span role="status">Đang tải lịch giỗ…</span> : calendarError ? <span role="alert">{calendarError}</span> : <details>
      <summary>{calendarWarnings.length} hồ sơ cần bổ sung thông tin lịch giỗ — xem chi tiết</summary>
      <ul>{calendarWarnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>
      <button type="button" onClick={() => setView('family')}>Mở gia phả để bổ sung</button>
    </details>}
  </aside>
  if (view === 'home') return <HomePage user={session.user} calendarState={calendarLoading ? 'loading' : calendarFailed ? 'error' : 'ready'} onPlan={openPlan} occasions={occasions} onUpdateOccasion={updateOccasion} onNavigate={setView} onLogout={() => { void logout() }} />
  if (view === 'calendar') return <CalendarPage user={session.user} status={calendarStatus} onPlan={openPlan} onYearChange={setCalendarYear} family={family} occasions={occasions} onNavigate={setView} onLogout={() => { void logout() }} />
  if (view === 'preparation') return <PreparationPage user={session.user} initialId={preparationId} occasions={occasions} onUpdateOccasion={updateOccasion} onNavigate={setView} onLogout={() => { void logout() }} />
  if (view === 'family') return <FamilyPage user={session.user} members={family} occasions={occasions} error={familyError} onSaveMember={saveMember} onToggleHidden={toggleMemberHidden} onNavigate={setView} onLogout={() => { void logout() }} />
  if (view === 'memories') return <MemoriesPage user={session.user} occasions={occasions} onNavigate={setView} onLogout={() => { void logout() }} />
  return <LandingPage onLogin={openLogin} onServices={() => setView('services')} onBuy={() => buy(null)} />
}
