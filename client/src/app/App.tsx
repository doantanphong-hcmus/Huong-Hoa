import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import AppFooter from '../components/AppFooter'
import AppHeader from '../components/AppHeader'
import '../styles/accounts.css'
import LandingPage from '../features/landing/LandingPage'
import type { CheckoutIntent } from '../features/v2/V2CheckoutPage'
import type { LandingSectionId, PublicHeaderProps } from '../components/PublicHeader'

const AccountsPage = lazy(() => import('../features/accounts/AccountsPage'))
const CalendarPage = lazy(() => import('../features/calendar/CalendarPage'))
const FamilyPage = lazy(() => import('../features/family/FamilyPage'))
const HomePage = lazy(() => import('../features/home/HomePage'))
const MemoriesPage = lazy(() => import('../features/memories/MemoriesPage'))
const PreparationPage = lazy(() => import('../features/preparation/PreparationPage'))
const V2BillingPage = lazy(() => import('../features/v2/V2BillingPage'))
const V2ChangePasswordPage = lazy(() => import('../features/v2/V2ChangePasswordPage'))
const V2CheckoutPage = lazy(() => import('../features/v2/V2CheckoutPage'))
const V2FamiliesPage = lazy(() => import('../features/v2/V2FamiliesPage'))
const V2ForgotPasswordPage = lazy(() => import('../features/v2/V2ForgotPasswordPage'))
const V2InvitePage = lazy(() => import('../features/v2/V2InvitePage'))
const V2LoginPage = lazy(() => import('../features/v2/V2LoginPage'))
const V2OnboardingPage = lazy(() => import('../features/v2/V2OnboardingPage'))
const V2PayForMePage = lazy(() => import('../features/v2/V2PayForMePage'))
const V2RsvpPublicPage = lazy(() => import('../features/v2/V2RsvpPublicPage'))
const V2ServicesPage = lazy(() => import('../features/v2/V2ServicesPage'))
const V2SignupPage = lazy(() => import('../features/v2/V2SignupPage'))
import { saveFamilyMember, setMemberHidden } from '../data/familyStore'
import type { FamilyMemberDraft, FamilyMemberRecord } from '../data/familyStore'
import { apiRequest, authApi, type AuthSession } from '../lib/api'
import { v2AuthApi, v2FamiliesApi, writeV2Session, type V2FamilySummary, type V2Session } from '../lib/v2Api'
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
  checkout: 'checkout',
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
  'checkout',
])

function extractFamilySlug(pathname: string, session: AuthSession | null): string {
  const fromName = slugifyFamilyName(session?.user.family_name)
  if (fromName) return fromName
  const fromOwner = session?.user.family_owner_id?.trim()
  if (fromOwner) return fromOwner.slice(0, 8)
  const match = pathname.match(/^\/dashboard\/([^/]+)\//)
  return match?.[1] || DEFAULT_FAMILY_SLUG
}

function pathForView(
  view: AppView,
  currentPathname: string,
  session: AuthSession | null,
  payToken?: string,
  inviteCode?: string,
  rsvpToken?: string,
  preparationId?: string,
): string {
  if (view === 'payForMe' && payToken) return `/pay/${encodeURIComponent(payToken)}`
  if (view === 'rsvp' && rsvpToken) return `/rsvp/${encodeURIComponent(rsvpToken)}`
  if (view === 'invite') return inviteCode ? `/invite?code=${encodeURIComponent(inviteCode)}` : '/invite'
  const staticPath = STATIC_VIEW_PATHS[view]
  if (staticPath) return staticPath
  const subPath = FAMILY_SUB_PATHS[view]
  if (subPath) {
    const base = `/dashboard/${extractFamilySlug(currentPathname, session)}/${subPath}`
    if (view === 'preparation' && preparationId) {
      return `${base}/${encodeURIComponent(preparationId)}`
    }
    return base
  }
  return '/'
}

function viewFromPath(pathname: string, search = ''): { view: AppView; payToken?: string; inviteCode?: string; rsvpToken?: string; preparationId?: string } {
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
  if (normalized === '/invite') {
    const code = new URLSearchParams(search).get('code')?.trim().toUpperCase() ?? ''
    return { view: 'invite', inviteCode: code }
  }
  const payMatch = normalized.match(/^\/pay\/([^/]+)$/)
  if (payMatch) return { view: 'payForMe', payToken: decodeURIComponent(payMatch[1]) }
  const rsvpMatch = normalized.match(/^\/rsvp\/([^/]+)$/)
  if (rsvpMatch) return { view: 'rsvp', rsvpToken: decodeURIComponent(rsvpMatch[1]) }
  const prepDetailMatch = normalized.match(/^\/dashboard\/[^/]+\/preparation\/([^/]+)$/)
  if (prepDetailMatch) return { view: 'preparation', preparationId: decodeURIComponent(prepDetailMatch[1]) }
  const match = normalized.match(/^\/dashboard\/[^/]+\/(family|calendar|preparation|memories|accounts|billing|checkout)$/)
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
      phone: v2.user.phone,
      avatar_path: v2.user.avatar_path ?? null,
      must_change_password: v2.user.must_change_password,
    },
  }
}

export default function App() {
  const initialRoute = viewFromPath(window.location.pathname, window.location.search)
  const [view, setView] = useState<AppView>(initialRoute.view)
  const [payToken, setPayToken] = useState(initialRoute.payToken ?? '')
  const [rsvpToken, setRsvpToken] = useState(initialRoute.rsvpToken ?? '')
  const [inviteCode, setInviteCode] = useState(initialRoute.inviteCode ?? '')
  const [pendingInviteCode, setPendingInviteCode] = useState('')
  const [checkoutIntent, setCheckoutIntent] = useState<CheckoutIntent | null>(null)
  const [verifyEmail, setVerifyEmail] = useState('')
  const [loginNotice, setLoginNotice] = useState('')
  const [landingSection, setLandingSection] = useState<LandingSectionId | undefined>(undefined)
  const [session, setSession] = useState<AuthSession | null>(null)
  const [checkingSession, setCheckingSession] = useState(true)
  const [family, setFamily] = useState<FamilyMemberRecord[]>([])
  const [familyError, setFamilyError] = useState('')
  const [occasions, setOccasions] = useState<MemorialEvent[]>([])
  const [preparationId, setPreparationId] = useState(initialRoute.preparationId ?? '')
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
      const next = viewFromPath(window.location.pathname, window.location.search)
      setView(next.view)
      if (next.payToken) setPayToken(next.payToken)
      if (next.rsvpToken) setRsvpToken(next.rsvpToken)
      if (next.inviteCode !== undefined) setInviteCode(next.inviteCode)
      setPreparationId(next.preparationId ?? '')
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  useEffect(() => {
    if (view === 'payForMe' || view === 'rsvp') return
    if (!checkingSession && !session && PROTECTED_VIEWS.has(view)) {
      intendedView.current = view
      setView('login')
      return
    }
    const targetPath = pathForView(view, window.location.pathname, session, payToken, inviteCode, rsvpToken, preparationId)
    const currentFull = `${window.location.pathname}${window.location.search}`
    if (currentFull !== targetPath) {
      window.history.pushState(null, '', targetPath)
    }
  }, [view, session, checkingSession, payToken, inviteCode, rsvpToken, preparationId])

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
      const routeView = viewFromPath(window.location.pathname, window.location.search).view
      if (
        PROTECTED_VIEWS.has(routeView) &&
        routeView !== 'pickFamily' &&
        routeView !== 'onboarding' &&
        routeView !== 'changePassword'
      ) {
        intendedView.current = routeView
      }
      setSession(toAppSession(storedV2))
      setCheckingSession(false)
      return
    }
    let active = true
    void authApi.restoreSession().then((restored) => {
      if (!active) return
      setSession(restored)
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
      setFamily([]); setFamilyError(''); setOccasions([])
      if (calendarCache.current && accountChanged) {
        setPreparationId('')
      }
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

  const pickFamilyById = async (familyId: string, targetView?: AppView) => {
    try {
      const opened = await authApi.selectFamily(familyId)
      if (!opened) {
        setView('pickFamily')
        return
      }
      currentSession.current = opened
      setSession(opened)
      const nextView = targetView ?? intendedView.current ?? 'home'
      intendedView.current = null
      setView(nextView)
    } catch (error) {
      // Nếu chỉ lỗi quyền gia phả (không phải 401 hết phiên) thì giữ người dùng ở danh sách gia phả
      if (v2AuthApi.storedSession()) {
        setView('pickFamily')
      } else {
        setLoginNotice(error instanceof Error ? error.message : 'Phiên đăng nhập đã hết hạn.')
        setView('login')
      }
    }
  }

  /** Sau khi đăng nhập: nếu có lời mời đang chờ thì tự động tham gia gia phả đó, không thì về LandingPage. */
  const handleV2AuthSuccess = async (v2Session: V2Session, nextFamilies: V2FamilySummary[], fromSignup = false) => {
    window.localStorage.removeItem('huong_hoa_family')
    const appSess = toAppSession(v2Session)
    currentSession.current = appSess
    setSession(appSess)
    setLoginNotice('')
    if (v2Session.user.must_change_password) {
      setView('changePassword')
      return
    }
    if (pendingInviteCode) {
      const code = pendingInviteCode
      setPendingInviteCode('')
      try {
        const joined = await v2FamiliesApi.joinByCode(code)
        await pickFamilyById(joined.family.id, 'home')
        return
      } catch {
        setView('pickFamily')
        return
      }
    }
    if (fromSignup && nextFamilies.length === 0) {
      setView('onboarding')
      return
    }
    if (intendedView.current && intendedView.current !== 'landing') {
      const target = intendedView.current
      if (nextFamilies.length === 1) {
        await pickFamilyById(nextFamilies[0].id, target)
      } else {
        setView('pickFamily')
      }
      return
    }
    if (nextFamilies.length === 1) {
      await pickFamilyById(nextFamilies[0].id, 'home')
      return
    }
    setView('pickFamily')
  }

  const openFamilyFromLanding = () => {
    if (!session) {
      setView('login')
      return
    }
    setView('pickFamily')
  }

  const refreshPermissions = async () => {
    const restored = await authApi.restoreSession()
    const roleChanged = restored?.user.role !== currentSession.current?.user.role
    setSession(restored)
    if (restored?.user.role !== 'Admin') {
      setView((current) => (current === 'accounts' || current === 'billing' || current === 'checkout' ? 'home' : current))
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
      window.localStorage.removeItem('huong_hoa_last_family')
      window.localStorage.removeItem('huong_hoa_session')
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

  const handleProfileUpdated = (updated: { full_name: string; phone: string | null; avatar_path?: string | null }) => {
    setSession((prev) => {
      if (!prev) return prev
      return {
        ...prev,
        user: {
          ...prev.user,
          full_name: updated.full_name,
          phone: updated.phone,
          avatar_path: updated.avatar_path ?? null,
        },
      }
    })
  }

  const buildPublicHeader = (active: 'landing' | 'services' | 'families'): PublicHeaderProps => ({
    active,
    user: session ? session.user : null,
    onTop: () => { setLandingSection('top'); setView('landing') },
    onSelectSlide: () => { setLandingSection('features'); setView('landing') },
    onSelectSection: (section) => { setLandingSection(section); setView('landing') },
    onServices: () => setView('services'),
    onFamilies: () => { openFamilyFromLanding() },
    onLogin: () => { setLoginNotice(''); setView('login') },
    onSignup: () => { setVerifyEmail(''); setView(session ? 'onboarding' : 'signup') },
    onLogout: session ? () => { void logout() } : undefined,
    onChangePassword: session ? () => setView('changePassword') : undefined,
    onProfileUpdated: handleProfileUpdated,
  })

  const pageFallback = <main className="p-8" role="status">Đang tải trang…</main>

  const renderView = () => {
    if (view === 'payForMe') {
      return <V2PayForMePage publicToken={payToken} onHome={() => setView('landing')} />
    }

    if (view === 'rsvp') {
      return <V2RsvpPublicPage token={rsvpToken} onHome={() => setView('landing')} />
    }

    if (checkingSession) return <main className="p-8">Đang kiểm tra phiên đăng nhập…</main>

    if (view === 'invite') {
      return (
        <V2InvitePage
          code={inviteCode}
          isLoggedIn={Boolean(session)}
          header={buildPublicHeader('families')}
          onLoginToAccept={() => { setPendingInviteCode(inviteCode); setView('login') }}
          onSignupToAccept={() => { setPendingInviteCode(inviteCode); setVerifyEmail(''); setView('signup') }}
          onJoined={(familyId) => { setPendingInviteCode(''); void pickFamilyById(familyId, 'home') }}
          onHome={() => setView('landing')}
        />
      )
    }

    if (view === 'services') {
      return (
        <V2ServicesPage
          header={buildPublicHeader('services')}
          footer={<AppFooter mode="public" onNavigate={setView} />}
          onStartFree={() => setView(session ? 'onboarding' : 'signup')}
        />
      )
    }

    if (view === 'signup') {
      return (
        <V2SignupPage
          initialVerifyEmail={verifyEmail}
          header={buildPublicHeader('landing')}
          onLogin={() => setView('login')}
          onVerified={(s, f) => { setVerifyEmail(''); return handleV2AuthSuccess(s, f, true) }}
        />
      )
    }

    if (view === 'forgotPassword') {
      return (
        <V2ForgotPasswordPage
          header={buildPublicHeader('landing')}
          onBackToLogin={() => setView('login')}
          onSuccess={(s, f) => handleV2AuthSuccess(s, f, false)}
        />
      )
    }

    if (view === 'login') {
      return (
        <V2LoginPage
          initialNotice={loginNotice}
          header={buildPublicHeader('landing')}
          onSignup={() => { setVerifyEmail(''); setView('signup') }}
          onForgotPassword={() => setView('forgotPassword')}
          onNeedVerifyEmail={(email) => { setVerifyEmail(email); setView('signup') }}
          onSuccess={(s, f) => handleV2AuthSuccess(s, f, false)}
        />
      )
    }

    if (!session || view === 'landing') {
      return (
        <LandingPage
          user={session ? session.user : null}
          initialSection={landingSection}
          onSectionHandled={() => setLandingSection(undefined)}
          onLogin={() => { setLoginNotice(''); setView('login') }}
          onServices={() => setView('services')}
          onBuy={() => { setVerifyEmail(''); setView(session ? 'onboarding' : 'signup') }}
          onFamilies={() => { void openFamilyFromLanding() }}
          onLogout={session ? () => { void logout() } : undefined}
          onChangePassword={session ? () => setView('changePassword') : undefined}
          onProfileUpdated={handleProfileUpdated}
        />
      )
    }

    const publicFooter = <AppFooter mode="public" onNavigate={setView} />
    const workspaceFooter = <AppFooter mode="workspace" onNavigate={setView} />

    if (view === 'changePassword' || session.user.must_change_password) {
      const v2 = v2AuthApi.storedSession()
      if (v2) {
        return (
          <>
            <V2ChangePasswordPage
              user={v2.user}
              header={buildPublicHeader('families')}
              onDone={(s, f) => handleV2AuthSuccess(s, f, false)}
            />
            {publicFooter}
          </>
        )
      }
    }

    if (view === 'onboarding') {
      return (
        <>
          <V2OnboardingPage
            user={session.user}
            header={buildPublicHeader('families')}
            onBack={() => setView('pickFamily')}
            onCreated={(familyId) => {
              void pickFamilyById(familyId, 'home')
            }}
          />
          {publicFooter}
        </>
      )
    }

    if (view === 'pickFamily' || !session.user.role) {
      const v2 = v2AuthApi.storedSession()
      if (v2) {
        return (
          <>
            <V2FamiliesPage
              user={v2.user}
              header={buildPublicHeader('families')}
              onSelectFamily={(fam) => { void pickFamilyById(fam.id) }}
              onCreateFamily={() => setView('onboarding')}
            />
            {publicFooter}
          </>
        )
      }
    }

    if (view === 'accounts') {
      return session.user.role === 'Admin'
        ? (
          <>
            <AccountsPage user={session.user} occasions={occasions} onNavigate={setView} onLogout={() => { void logout() }} onPermissionsChanged={refreshPermissions} />
            {workspaceFooter}
          </>
        )
        : (
          <div className="accounts-page">
            <div className="accounts-stage">
              <div className="accounts-canvas">
                <AppHeader user={session.user} active="accounts" occasions={occasions} onNavigate={setView} onLogout={() => { void logout() }} />
                <main className="accounts-content">
                  <section className="v2-empty-box">
                    <h2>Không có quyền truy cập</h2>
                    <p>Chỉ Quản trị viên hoặc Trưởng tộc mới được quản trị tài khoản gia phả.</p>
                    <div style={{ marginTop: 18 }}>
                      <button type="button" onClick={() => setView('home')}>Về trang chủ</button>
                    </div>
                  </section>
                </main>
                {workspaceFooter}
              </div>
            </div>
          </div>
        )
    }

    if (view === 'billing') {
      return session.user.role === 'Admin'
        ? (
          <>
            <V2BillingPage
              user={session.user}
              occasions={occasions}
              onNavigate={setView}
              onLogout={() => { void logout() }}
              onStartCheckout={(intent) => { setCheckoutIntent(intent); setView('checkout') }}
            />
            {workspaceFooter}
          </>
        )
        : (
          <div className="accounts-page">
            <div className="accounts-stage">
              <div className="accounts-canvas">
                <AppHeader user={session.user} active="billing" occasions={occasions} onNavigate={setView} onLogout={() => { void logout() }} />
                <main className="accounts-content">
                  <section className="v2-empty-box">
                    <h2>Không có quyền truy cập</h2>
                    <p>Chỉ Quản trị viên hoặc Trưởng tộc mới được quản lý gói cước.</p>
                    <div style={{ marginTop: 18 }}>
                      <button type="button" onClick={() => setView('home')}>Về trang chủ</button>
                    </div>
                  </section>
                </main>
                {workspaceFooter}
              </div>
            </div>
          </div>
        )
    }

    if (view === 'checkout') {
      if (session.user.role !== 'Admin') {
        return (
          <div className="accounts-page">
            <div className="accounts-stage">
              <div className="accounts-canvas">
                <AppHeader user={session.user} active="billing" occasions={occasions} onNavigate={setView} onLogout={() => { void logout() }} />
                <main className="accounts-content">
                  <section className="v2-empty-box">
                    <h2>Không có quyền truy cập</h2>
                    <p>Chỉ Quản trị viên hoặc Trưởng tộc mới được quản lý gói cước.</p>
                    <div style={{ marginTop: 18 }}>
                      <button type="button" onClick={() => setView('home')}>Về trang chủ</button>
                    </div>
                  </section>
                </main>
                {workspaceFooter}
              </div>
            </div>
          </div>
        )
      }
      if (!checkoutIntent) {
        return (
          <>
            <V2BillingPage
              user={session.user}
              occasions={occasions}
              onNavigate={setView}
              onLogout={() => { void logout() }}
              onStartCheckout={(intent) => { setCheckoutIntent(intent); setView('checkout') }}
            />
            {workspaceFooter}
          </>
        )
      }
      return (
        <>
          <V2CheckoutPage
            user={session.user}
            header={buildPublicHeader('families')}
            intent={checkoutIntent}
            onBackToBilling={() => { setCheckoutIntent(null); setView('billing') }}
            onBackToApp={() => { setCheckoutIntent(null); setView('home') }}
            onOrderPaid={refreshPermissions}
          />
          {publicFooter}
        </>
      )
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

    if (view === 'home') {
      return (
        <>
          <HomePage user={session.user} calendarState={calendarLoading ? 'loading' : calendarFailed ? 'error' : 'ready'} onPlan={openPlan} occasions={occasions} onUpdateOccasion={updateOccasion} onNavigate={setView} onLogout={() => { void logout() }} />
          {workspaceFooter}
        </>
      )
    }
    if (view === 'calendar') {
      return (
        <>
          <CalendarPage user={session.user} status={calendarStatus} onPlan={openPlan} onYearChange={setCalendarYear} family={family} occasions={occasions} onNavigate={setView} onLogout={() => { void logout() }} />
          {workspaceFooter}
        </>
      )
    }
    if (view === 'preparation') {
      return (
        <>
          <PreparationPage user={session.user} initialId={preparationId} onSelectEvent={setPreparationId} occasions={occasions} onUpdateOccasion={updateOccasion} onNavigate={setView} onLogout={() => { void logout() }} />
          {workspaceFooter}
        </>
      )
    }
    if (view === 'family') {
      return (
        <>
          <FamilyPage user={session.user} members={family} occasions={occasions} error={familyError} onSaveMember={saveMember} onToggleHidden={toggleMemberHidden} onNavigate={setView} onLogout={() => { void logout() }} />
          {workspaceFooter}
        </>
      )
    }
    if (view === 'memories') {
      return (
        <>
          <MemoriesPage user={session.user} occasions={occasions} onNavigate={setView} onLogout={() => { void logout() }} />
          {workspaceFooter}
        </>
      )
    }

    return (
      <LandingPage
        user={session.user}
        initialSection={landingSection}
        onSectionHandled={() => setLandingSection(undefined)}
        onLogin={() => { setLoginNotice(''); setView('login') }}
        onServices={() => setView('services')}
        onBuy={() => { setVerifyEmail(''); setView('onboarding') }}
        onFamilies={() => { void openFamilyFromLanding() }}
        onLogout={() => { void logout() }}
        onChangePassword={() => setView('changePassword')}
        onProfileUpdated={handleProfileUpdated}
      />
    )
  }

  return <Suspense fallback={pageFallback}>{renderView()}</Suspense>
}
