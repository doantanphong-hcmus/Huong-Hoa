import { useCallback, useEffect, useState } from 'react'
import LandingPage from '../features/landing/LandingPage'
import V2ChangePasswordPage from '../features/v2/V2ChangePasswordPage'
import V2FamiliesPage from '../features/v2/V2FamiliesPage'
import V2ForgotPasswordPage from '../features/v2/V2ForgotPasswordPage'
import V2LoginPage from '../features/v2/V2LoginPage'
import V2OnboardingPage from '../features/v2/V2OnboardingPage'
import V2PayForMePage from '../features/v2/V2PayForMePage'
import V2ServicesPage from '../features/v2/V2ServicesPage'
import V2SignupPage from '../features/v2/V2SignupPage'
import V2WorkspacePage from '../features/v2/V2WorkspacePage'
import { v2AuthApi, type V2FamilySummary, type V2Session } from '../lib/v2Api'

type RouteState =
  | { view: 'landing' }
  | { view: 'login'; notice?: string }
  | { view: 'signup'; verifyEmail?: string }
  | { view: 'forgotPassword' }
  | { view: 'services' }
  | { view: 'onboarding' }
  | { view: 'families' }
  | { view: 'payForMe'; token: string }
  | { view: 'workspace'; slug: string; tab: 'overview' | 'members' | 'billing'; orderToken?: string }

function parseLocation(): RouteState {
  const path = window.location.pathname.replace(/\/+$/, '') || '/'
  const search = new URLSearchParams(window.location.search)

  if (path === '/login') return { view: 'login' }
  if (path === '/signup') return { view: 'signup' }
  if (path === '/forgot-password') return { view: 'forgotPassword' }
  if (path === '/services') return { view: 'services' }
  if (path === '/onboarding') return { view: 'onboarding' }
  if (path === '/families') return { view: 'families' }

  const payMatch = path.match(/^\/pay\/([^/]+)$/)
  if (payMatch) return { view: 'payForMe', token: decodeURIComponent(payMatch[1]) }

  const wsMatch = path.match(/^\/f\/([^/]+)\/(overview|members|billing)$/)
  if (wsMatch) {
    return {
      view: 'workspace',
      slug: decodeURIComponent(wsMatch[1]),
      tab: wsMatch[2] as 'overview' | 'members' | 'billing',
      orderToken: search.get('order') ?? undefined,
    }
  }

  return { view: 'landing' }
}

function urlForRoute(route: RouteState): string {
  switch (route.view) {
    case 'landing':
      return '/'
    case 'login':
      return '/login'
    case 'signup':
      return '/signup'
    case 'forgotPassword':
      return '/forgot-password'
    case 'services':
      return '/services'
    case 'onboarding':
      return '/onboarding'
    case 'families':
      return '/families'
    case 'payForMe':
      return `/pay/${encodeURIComponent(route.token)}`
    case 'workspace': {
      const qs = route.orderToken ? `?order=${encodeURIComponent(route.orderToken)}` : ''
      return `/f/${encodeURIComponent(route.slug)}/${route.tab}${qs}`
    }
  }
}

export default function App() {
  const [route, setRoute] = useState<RouteState>(() => parseLocation())
  const [session, setSession] = useState<V2Session | null>(() => v2AuthApi.storedSession())
  const [families, setFamilies] = useState<V2FamilySummary[]>([])
  const [checking, setChecking] = useState(() => Boolean(v2AuthApi.storedSession()))

  const navigate = useCallback((next: RouteState, replace = false) => {
    setRoute(next)
    const targetUrl = urlForRoute(next)
    const currentUrl = `${window.location.pathname}${window.location.search}`
    if (currentUrl !== targetUrl) {
      if (replace) window.history.replaceState(null, '', targetUrl)
      else window.history.pushState(null, '', targetUrl)
    }
  }, [])

  useEffect(() => {
    const onPop = () => setRoute(parseLocation())
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  useEffect(() => {
    const onEnded = (ev: Event) => {
      const msg = (ev as CustomEvent<string>).detail
      setSession(null)
      setFamilies([])
      navigate({ view: 'login', notice: msg }, true)
    }
    window.addEventListener('huong-hoa-v2-session-ended', onEnded)
    return () => window.removeEventListener('huong-hoa-v2-session-ended', onEnded)
  }, [navigate])

  useEffect(() => {
    const stored = v2AuthApi.storedSession()
    if (!stored) {
      setChecking(false)
      return
    }
    let active = true
    void v2AuthApi
      .me()
      .then((res) => {
        if (!active) return
        setSession({ ...stored, user: res.user })
        setFamilies(res.families)
      })
      .catch(() => {
        if (!active) return
        setSession(null)
        setFamilies([])
      })
      .finally(() => {
        if (active) setChecking(false)
      })
    return () => {
      active = false
    }
  }, [])

  const handleAuthSuccess = (nextSession: V2Session, nextFamilies: V2FamilySummary[]) => {
    setSession(nextSession)
    setFamilies(nextFamilies)
    if (nextSession.user.must_change_password) return
    if (nextFamilies.length === 1) {
      navigate({ view: 'workspace', slug: nextFamilies[0].slug, tab: 'overview' })
    } else if (nextFamilies.length === 0) {
      navigate({ view: 'onboarding' })
    } else {
      navigate({ view: 'families' })
    }
  }

  const logout = async () => {
    await v2AuthApi.logout()
    setSession(null)
    setFamilies([])
    navigate({ view: 'landing' })
  }

  if (route.view === 'payForMe') {
    return <V2PayForMePage publicToken={route.token} onHome={() => navigate({ view: 'landing' })} />
  }

  if (route.view === 'services') {
    return (
      <V2ServicesPage
        isLoggedIn={Boolean(session)}
        onHome={() => navigate({ view: 'landing' })}
        onLogin={() => navigate(session ? { view: 'families' } : { view: 'login' })}
        onStartFree={() => navigate(session ? { view: 'onboarding' } : { view: 'signup' })}
      />
    )
  }

  if (checking) {
    return <main style={{ padding: 32 }}>Đang kiểm tra phiên làm việc…</main>
  }

  if (route.view === 'signup') {
    return (
      <V2SignupPage
        initialVerifyEmail={route.verifyEmail}
        onHome={() => navigate({ view: 'landing' })}
        onLogin={() => navigate({ view: 'login' })}
        onVerified={handleAuthSuccess}
      />
    )
  }

  if (route.view === 'forgotPassword') {
    return (
      <V2ForgotPasswordPage
        onBackToLogin={() => navigate({ view: 'login' })}
        onSuccess={handleAuthSuccess}
      />
    )
  }

  if (route.view === 'login') {
    return (
      <V2LoginPage
        initialNotice={route.notice}
        onHome={() => navigate({ view: 'landing' })}
        onSignup={() => navigate({ view: 'signup' })}
        onForgotPassword={() => navigate({ view: 'forgotPassword' })}
        onServices={() => navigate({ view: 'services' })}
        onNeedVerifyEmail={(email) => navigate({ view: 'signup', verifyEmail: email })}
        onSuccess={handleAuthSuccess}
      />
    )
  }

  if (!session) {
    if (route.view === 'onboarding' || route.view === 'families' || route.view === 'workspace') {
      return (
        <V2LoginPage
          initialNotice="Vui lòng đăng nhập để truy cập không gian gia phả."
          onHome={() => navigate({ view: 'landing' })}
          onSignup={() => navigate({ view: 'signup' })}
          onForgotPassword={() => navigate({ view: 'forgotPassword' })}
          onServices={() => navigate({ view: 'services' })}
          onNeedVerifyEmail={(email) => navigate({ view: 'signup', verifyEmail: email })}
          onSuccess={handleAuthSuccess}
        />
      )
    }
    return (
      <LandingPage
        onLogin={() => navigate({ view: 'login' })}
        onServices={() => navigate({ view: 'services' })}
        onBuy={() => navigate({ view: 'signup' })}
      />
    )
  }

  if (session.user.must_change_password) {
    return (
      <V2ChangePasswordPage
        user={session.user}
        onDone={handleAuthSuccess}
        onLogout={() => { void logout() }}
      />
    )
  }

  if (route.view === 'onboarding') {
    return (
      <V2OnboardingPage
        onBack={() => navigate({ view: 'families' })}
        onLogout={() => { void logout() }}
        onCreated={(fam) => {
          setFamilies((prev) => [...prev, fam])
          navigate({ view: 'workspace', slug: fam.slug, tab: 'overview' })
        }}
      />
    )
  }

  if (route.view === 'workspace') {
    const activeFamily = families.find((f) => f.slug === route.slug) ?? families[0]
    if (activeFamily) {
      return (
        <V2WorkspacePage
          user={session.user}
          family={activeFamily}
          initialTab={route.tab}
          initialOrderToken={route.orderToken}
          onTabChange={(tab) => navigate({ view: 'workspace', slug: activeFamily.slug, tab })}
          onOrderTokenChange={(token) =>
            navigate({
              view: 'workspace',
              slug: activeFamily.slug,
              tab: 'billing',
              orderToken: token ?? undefined,
            }, true)
          }
          onSwitchFamily={() => navigate({ view: 'families' })}
          onLogout={() => { void logout() }}
        />
      )
    }
  }

  if (route.view === 'landing') {
    return (
      <LandingPage
        onLogin={() => navigate({ view: 'families' })}
        onServices={() => navigate({ view: 'services' })}
        onBuy={() => navigate({ view: 'onboarding' })}
      />
    )
  }

  return (
    <V2FamiliesPage
      user={session.user}
      onSelectFamily={(fam) => navigate({ view: 'workspace', slug: fam.slug, tab: 'overview' })}
      onCreateFreeFamily={() => navigate({ view: 'onboarding' })}
      onLogout={() => { void logout() }}
    />
  )
}
