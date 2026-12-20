import { useCallback, useEffect, useRef, useState } from 'react'
import AccountsPage from '../features/accounts/AccountsPage'
import '../styles/accounts.css'
import CalendarPage from '../features/calendar/CalendarPage'
import FamilyPage from '../features/family/FamilyPage'
import HomePage from '../features/home/HomePage'
import LandingPage from '../features/landing/LandingPage'
import MemoriesPage from '../features/memories/MemoriesPage'
import PreparationPage from '../features/preparation/PreparationPage'
import V2BillingPage from '../features/v2/V2BillingPage'
import V2ChangePasswordPage from '../features/v2/V2ChangePasswordPage'
import V2FamiliesPage from '../features/v2/V2FamiliesPage'
import V2ForgotPasswordPage from '../features/v2/V2ForgotPasswordPage'
import V2LoginPage from '../features/v2/V2LoginPage'
import V2OnboardingPage from '../features/v2/V2OnboardingPage'
import V2PayForMePage from '../features/v2/V2PayForMePage'
import V2ServicesPage from '../features/v2/V2ServicesPage'
import V2SignupPage from '../features/v2/V2SignupPage'
import { saveFamilyMember, setMemberHidden } from '../data/familyStore'
import type { FamilyMemberDraft, FamilyMemberRecord } from '../data/familyStore'
import { apiRequest, authApi, type AuthSession } from '../lib/api'
import { v2AuthApi, writeV2Session, type V2FamilySummary, type V2Session } from '../lib/v2Api'
import type { AppView, MemorialEvent, UpdateOccasion } from '../types/app'

interface CalendarResult { year: number; events: MemorialEvent[]; warnings: string[] }

const familyScope = (session: AuthSession | null) =>
  session?.user.family_owner_id ? `${session.user.id}:${session.user.family_owner_id}` : undefined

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
  signup: '/signup',
  forgotPassword: '/forgot-password',
  services: '/services',
  onboarding: '/onboarding',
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
  billing: 'billing',
}

const PROTECTED_VIEWS = new Set<AppView>([
  'onboarding',
  'changePassword',
  'pickFamily',
  'home',
  'family',
  'calendar',
  'preparation',
  'memories',
  'accounts',
  'billing',
])

function extractFamilySlug(pathname: string, session: AuthSession | null): string {
  const fromName = slugifyFamilyName(session?.user.family_name)
  if (fromName) return fromName
  const fromOwner = session?.user.family_owner_id?.trim()
  if (fromOwner) return fromOwner.slice(0, 8)
  const match = pathname.match(/^\/dashboard\/([^/]+)\//)
  return match?.[1] || DEFAULT_FAMILY_SLUG
}

function pathForView(view: AppView, currentPathname: string, session: AuthSession | null, payToken?: string): string {
  if (view === 'payForMe' && payToken) return `/pay/${encodeURIComponent(payToken)}`
  const staticPath = STATIC_VIEW_PATHS[view]
  if (staticPath) return staticPath
  const subPath = FAMILY_SUB_PATHS[view]
  if (subPath) return `/dashboard/${extractFamilySlug(currentPathname, session)}/${subPath}`
  return '/'
}

function viewFromPath(pathname: string): { view: AppView; payToken?: string } {
  const normalized = pathname.replace(/\/+$/, '') || '/'
  if (normalized === '/') return { view: 'landing' }
  if (normalized === '/login') return { view: 'login' }
  if (normalized === '/signup') return { view: 'signup' }
  if (normalized === '/forgot-password') return { view: 'forgotPassword' }
  if (normalized === '/services') return { view: 'services' }
  if (normalized === '/onboarding') return { view: 'onboarding' }
  if (normalized === '/change-password') return { view: 'changePassword' }
  if (normalized === '/families') return { view: 'pickFamily' }
  if (normalized === '/dashboard') return { view: 'home' }
  const payMatch = normalized.match(/^\/pay\/([^/]+)$/)
  if (payMatch) return { view: 'payForMe', payToken: decodeURIComponent(payMatch[1]) }
  const match = normalized.match(/^\/dashboard\/[^/]+\/(family|calendar|preparation|memories|accounts|billing)$/)
  if (match) return { view: match[1] as AppView }
  return { view: 'landing' }
}

function toAppSession(v2: V2Session, existing?: AuthSession | null): AuthSession {
  return {
    access_token: v2.access_token,
    refresh_token: v2.refresh_token,
    expires_at: v2.expires_at,
    user: {
      ...(existing?.user ?? {}),
      id: v2.user.id,
      email: v2.user.email,
      full_name: v2.user.full_name,
      must_change_password: v2.user.must_change_password,
    },
  }
}

export default function App() {
  const initialRoute = viewFromPath(window.location.pathname)
  const [view, setView] = useState<AppView>(initialRoute.view)
  const [payToken, setPayToken] = useState(initialRoute.payToken ?? '')
  const [verifyEmail, setVerifyEmail] = useState('')
  const [loginNotice, setLoginNotice] = useState('')
  const [session, setSession] = useState<AuthSession | null>(null)
  const [checkingSession, setCheckingSession] = useState(true)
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
  const intendedView = useRef<AppView | null>(null)
  const familyLoadedAt = useRef(0)
  currentSession.current = session

  useEffect(() => {
    const onPopState = () => {
      const next = viewFromPath(window.location.pathname)
      setView(next.view)
      if (next.payToken) setPayToken(next.payToken)
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  useEffect(() => {
    if (view === 'payForMe') return
    if (!checkingSession && !session && PROTECTED_VIEWS.has(view)) {
      intendedView.current = view
      setView('login')
      return
    }
    const targetPath = pathForView(view, window.location.pathname, session, payToken)
    if (window.location.pathname !== targetPath) {
      window.history.pushState(null, '', targetPath)
    }
  }, [view, session, checkingSession, payToken])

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
    const storedV2 = v2AuthApi.storedSession()
    if (!storedV2) {
      setCheckingSession(false)
      return
    }
    if (storedV2.user.must_change_password) {
      setSession(toAppSession(storedV2))
      setView('changePassword')
      setCheckingSession(false)
      return
    }
    if (!authApi.activeFamily()) {
      setSession(toAppSession(storedV2))
      setView((curr) => (curr === 'onboarding' ? 'onboarding' : 'pickFamily'))
      setCheckingSession(false)
      return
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
      setLoginNotice(error instanceof Error ? error.message : 'Không kiểm tra được phiên đăng nhập.')
      writeV2Session(null)
      setView('login')
      setCheckingSession(false)
    })
    return () => { active = false }
  }, [])

  const refreshFamily = useCallback(() => {
    if (userId) setFamilyRevision((revision) => revision + 1)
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
    const cache = !invalidated && calendarCache.current
      ? calendarCache.current
      : { userId, revision: familyRevision, years: new Map<number, CalendarResult>() }
    calendarCache.current = cache
    let active = true
    setCalendarFailed(false)
    setCalendarError('')
    const years = Array.from(new Set([calendarYear, new Date().getFullYear(), new Date().getFullYear() + 1]))
    const missing = years.filter((year) => !cache.years.has(year))
    setCalendarLoading(missing.length > 0)
    const request = missing.length
      ? apiRequest<{ members: FamilyMemberRecord[]; calendars: CalendarResult[] }>(`/api/family/memorials?years=${missing.join(',')}`)
      : Promise.resolve(null)
    void request.then((result) => {
      if (!active || calendarCache.current !== cache) return
      if (result) {
        setFamily(result.members); setFamilyError(''); familyLoadedAt.current = Date.now()
        for (const calendar of result.calendars) cache.years.set(calendar.year, calendar)
      }
      const events = Array.from(new Map([...cache.years.values()].flatMap((r) => r.events).map((e) => [e.id, e])).values())
        .sort((a, b) => a.date.localeCompare(b.date))
      setOccasions(events)
      setCalendarWarnings(Array.from(new Set(years.flatMap((year) => cache.years.get(year)?.warnings ?? []))))
    }).catch((error: unknown) => {
      if (active && calendarCache.current === cache) {
        setCalendarFailed(true)
        setCalendarError(error instanceof Error ? error.message : 'Không tải được lịch giỗ.')
        if (invalidated) setFamilyError('Chưa tải được gia phả và lịch giỗ mới nhất. Vui lòng tải lại trang.')
      }
    }).finally(() => {
      if (active && calendarCache.current === cache) setCalendarLoading(false)
    })
    return () => { active = false }
  }, [userId, familyRevision, calendarYear])

  useEffect(() => {
    const ended = (event: Event) => {
      currentSession.current = null
      setSession(null)
      setFamily([])
      writeV2Session(null)
      setView('login')
      setLoginNotice((event as CustomEvent<string>).detail)
    }
    window.addEventListener('huong-hoa-session-ended', ended)
    return () => window.removeEventListener('huong-hoa-session-ended', ended)
  }, [])

  const pickFamilyById = async (familyId: string) => {
    const opened = await authApi.selectFamily(familyId)
    currentSession.current = opened
    setSession(opened)
    const nextView = intendedView.current ?? 'home'
    intendedView.current = null
    setView(opened ? nextView : 'login')
  }

  const handleV2AuthSuccess = async (v2Session: V2Session, nextFamilies: V2FamilySummary[]) => {
    const appSess = toAppSession(v2Session)
    currentSession.current = appSess
    setSession(appSess)
    setLoginNotice('')
    if (v2Session.user.must_change_password) {
      setView('changePassword')
      return
    }
    if (nextFamilies.length === 1) {
      await pickFamilyById(nextFamilies[0].id)
    } else if (nextFamilies.length === 0) {
      setView('onboarding')
    } else {
      setView('pickFamily')
    }
  }

  const refreshPermissions = async () => {
    const restored = await authApi.restoreSession()
    const roleChanged = restored?.user.role !== currentSession.current?.user.role
    setSession(restored)
    if (restored?.user.role !== 'Admin') {
      setView((current) => (current === 'accounts' || current === 'billing' ? 'home' : current))
    }
    if (roleChanged) {
      setFamily([]); setOccasions([]); setCalendarWarnings([])
      if (restored) refreshFamily()
    }
  }

  const logout = async () => {
    try {
      await v2AuthApi.logout()
      window.localStorage.removeItem('huong_hoa_family')
      setView('landing')
    } finally {
      setFamily([]); setOccasions([])
      setFamilyError(''); setPreparationId(''); calendarCache.current = null; familyLoadedAt.current = 0
      setCalendarWarnings([]); setCalendarError(''); setCalendarFailed(false); setCalendarLoading(false)
      setCalendarYear(new Date().getFullYear())
      currentSession.current = null
      setSession(null)
    }
  }

  const saveMember = async (member: FamilyMemberDraft) => {
    const id = await saveFamilyMember(member)
    setFamilyRevision((revision) => revision + 1)
    return id
  }

  const toggleMemberHidden = async (memberId: string, hidden: boolean) => {
    await setMemberHidden(memberId, hidden)
    setFamilyRevision((revision) => revision + 1)
  }

  if (view === 'payForMe') {
    return <V2PayForMePage publicToken={payToken} onHome={() => setView('landing')} />
  }

  if (checkingSession) return <main style={{ padding: 32 }}>Đang kiểm tra phiên đăng nhập…</main>

  if (view === 'services') {
    return (
      <V2ServicesPage
        isLoggedIn={Boolean(session)}
        onHome={() => setView(session ? 'pickFamily' : 'landing')}
        onLogin={() => setView(session ? 'pickFamily' : 'login')}
        onStartFree={() => setView(session ? 'onboarding' : 'signup')}
      />
    )
  }

  if (view === 'signup') {
    return (
      <V2SignupPage
        initialVerifyEmail={verifyEmail}
        onHome={() => setView('landing')}
        onLogin={() => setView('login')}
        onVerified={(s, f) => { setVerifyEmail(''); void handleV2AuthSuccess(s, f) }}
      />
    )
  }

  if (view === 'forgotPassword') {
    return (
      <V2ForgotPasswordPage
        onBackToLogin={() => setView('login')}
        onSuccess={(s, f) => { void handleV2AuthSuccess(s, f) }}
      />
    )
  }

  if (view === 'login') {
    return (
      <V2LoginPage
        initialNotice={loginNotice}
        onHome={() => setView('landing')}
        onSignup={() => { setVerifyEmail(''); setView('signup') }}
        onForgotPassword={() => setView('forgotPassword')}
        onServices={() => setView('services')}
        onNeedVerifyEmail={(email) => { setVerifyEmail(email); setView('signup') }}
        onSuccess={(s, f) => { void handleV2AuthSuccess(s, f) }}
      />
    )
  }

  if (!session) {
    return (
      <LandingPage
        onLogin={() => { setLoginNotice(''); setView('login') }}
        onServices={() => setView('services')}
        onBuy={() => { setVerifyEmail(''); setView('signup') }}
      />
    )
  }

  if (view === 'changePassword' || session.user.must_change_password) {
    const v2 = v2AuthApi.storedSession()
    if (v2) {
      return (
        <V2ChangePasswordPage
          user={v2.user}
          onDone={(s, f) => { void handleV2AuthSuccess(s, f) }}
          onLogout={() => { void logout() }}
        />
      )
    }
  }

  if (view === 'onboarding') {
    return (
      <V2OnboardingPage
        onBack={() => setView('pickFamily')}
        onLogout={() => { void logout() }}
        onCreated={(fam) => { void pickFamilyById(fam.id) }}
      />
    )
  }

  if (view === 'pickFamily' || !session.user.role) {
    const v2 = v2AuthApi.storedSession()
    if (v2) {
      return (
        <V2FamiliesPage
          user={v2.user}
          onSelectFamily={(fam) => { void pickFamilyById(fam.id) }}
          onCreateFreeFamily={() => setView('onboarding')}
          onLogout={() => { void logout() }}
        />
      )
    }
  }

  if (view === 'accounts') {
    return session.user.role === 'Admin'
      ? <AccountsPage user={session.user} occasions={occasions} onNavigate={setView} onLogout={() => { void logout() }} onPermissionsChanged={refreshPermissions} />
      : <main style={{ padding: 32 }}>Bạn không có quyền quản trị tài khoản. <button type="button" onClick={() => setView('home')}>Về trang chủ</button></main>
  }

  if (view === 'billing') {
    return session.user.role === 'Admin'
      ? <V2BillingPage user={session.user} occasions={occasions} onNavigate={setView} onLogout={() => { void logout() }} onPermissionsChanged={refreshPermissions} />
      : <main style={{ padding: 32 }}>Chỉ Quản trị viên (Admin/Owner) mới được quản lý gói cước. <button type="button" onClick={() => setView('home')}>Về trang chủ</button></main>
  }

  const calendarStatus = (calendarLoading || calendarError || calendarWarnings.length > 0) && (
    <aside aria-label="Thông báo lịch giỗ">
      {calendarLoading ? <span role="status">Đang tải lịch giỗ…</span>
        : calendarError ? <span role="alert">{calendarError}</span>
        : <details>
          <summary>{calendarWarnings.length} hồ sơ cần bổ sung thông tin lịch giỗ — xem chi tiết</summary>
          <ul>{calendarWarnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>
          <button type="button" onClick={() => setView('family')}>Mở gia phả để bổ sung</button>
        </details>}
    </aside>
  )

  if (view === 'home') return <HomePage user={session.user} calendarState={calendarLoading ? 'loading' : calendarFailed ? 'error' : 'ready'} onPlan={openPlan} occasions={occasions} onUpdateOccasion={updateOccasion} onNavigate={setView} onLogout={() => { void logout() }} />
  if (view === 'calendar') return <CalendarPage user={session.user} status={calendarStatus} onPlan={openPlan} onYearChange={setCalendarYear} family={family} occasions={occasions} onNavigate={setView} onLogout={() => { void logout() }} />
  if (view === 'preparation') return <PreparationPage user={session.user} initialId={preparationId} occasions={occasions} onUpdateOccasion={updateOccasion} onNavigate={setView} onLogout={() => { void logout() }} />
  if (view === 'family') return <FamilyPage user={session.user} members={family} occasions={occasions} error={familyError} onSaveMember={saveMember} onToggleHidden={toggleMemberHidden} onNavigate={setView} onLogout={() => { void logout() }} />
  if (view === 'memories') return <MemoriesPage user={session.user} occasions={occasions} onNavigate={setView} onLogout={() => { void logout() }} />

  return (
    <LandingPage
      onLogin={() => { setLoginNotice(''); setView(session ? 'pickFamily' : 'login') }}
      onServices={() => setView('services')}
      onBuy={() => { setVerifyEmail(''); setView(session ? 'onboarding' : 'signup') }}
    />
  )
}
