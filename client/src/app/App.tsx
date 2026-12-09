import { useCallback, useEffect, useRef, useState } from 'react'
import AccountsPage from '../features/accounts/AccountsPage'
import ActivateAccountPage from '../features/accounts/ActivateAccountPage'
import '../styles/accounts.css'
import AuthPage from '../features/auth/AuthPage'
import CalendarPage from '../features/calendar/CalendarPage'
import FamilyPage from '../features/family/FamilyPage'
import HomePage from '../features/home/HomePage'
import LandingPage from '../features/landing/LandingPage'
import PreparationPage from '../features/preparation/PreparationPage'
import { memorialEvents } from '../data/calendar'
import { loadFamily, saveFamilyMember, setMemberHidden } from '../data/familyStore'
import type { FamilyMemberDraft, FamilyMemberRecord } from '../data/familyStore'
import { authApi, readInvitation } from '../lib/api'
import type { AuthSession } from '../lib/api'
import type { AppView, UpdateOccasion } from '../types/app'

export default function App() {
  const [invitation, setInvitation] = useState(readInvitation)
  const [view, setView] = useState<AppView>('landing')
  const [session, setSession] = useState<AuthSession | null>(null)
  const [checkingSession, setCheckingSession] = useState(true)
  const [authError, setAuthError] = useState('')
  const [family, setFamily] = useState<FamilyMemberRecord[]>([])
  const [familyError, setFamilyError] = useState('')
  const [occasions, setOccasions] = useState(memorialEvents)
  const userId = session?.user.id
  const initialInvitation = useRef(invitation)
  const currentSession = useRef(session)
  const currentView = useRef(view)
  const familyLoadedAt = useRef(0)
  currentSession.current = session
  currentView.current = view
  const updateOccasion: UpdateOccasion = (date, updater) => setOccasions((items) => items.map((item) => item.date === date ? updater(item) : item))

  useEffect(() => {
    if (initialInvitation.current) { window.history.replaceState(null, '', window.location.pathname); setCheckingSession(false); return }
    let active = true
    void authApi.restoreSession().then((restored) => {
      if (!active) return
      setSession(restored)
      if (restored) setView('home')
      setCheckingSession(false)
    }).catch((error: unknown) => {
      if (!active) return
      setAuthError(error instanceof Error ? error.message : 'Không kiểm tra được phiên đăng nhập.')
      setView('login')
      setCheckingSession(false)
    })
    return () => { active = false }
  }, [])

  const refreshFamily = useCallback(async () => {
    if (!userId) return
    const members = await loadFamily()
    if (currentSession.current?.user.id === userId) {
      setFamily(members); setFamilyError(''); familyLoadedAt.current = Date.now()
    }
  }, [userId])

  useEffect(() => {
    if (!userId) { setFamily([]); return }
    let active = true
    familyLoadedAt.current = 0
    void refreshFamily().catch((error: unknown) => {
      if (active) setFamilyError(error instanceof Error ? error.message : 'Không tải được dữ liệu gia phả.')
    })
    return () => { active = false }
  }, [userId, refreshFamily])

  useEffect(() => {
    if (userId && view === 'family' && Date.now() - familyLoadedAt.current >= 120000) {
      void refreshFamily().catch((error: unknown) => setFamilyError(error instanceof Error ? error.message : 'Không tải được gia phả.'))
    }
  }, [userId, view, refreshFamily])

  const refreshPermissions = async () => {
    const restored = await authApi.restoreSession()
    const roleChanged = restored?.user.role !== currentSession.current?.user.role
    setSession(restored)
    if (restored?.user.role !== 'Admin') setView((current) => current === 'accounts' ? 'home' : current)
    if (roleChanged) { setFamily([]); if (restored) await refreshFamily() }
  }
  useEffect(() => {
    if (!userId) return
    let active = true
    let inFlight = false
    let lastCheck = Date.now()
    const refresh = () => {
      if (document.hidden || inFlight || Date.now() - lastCheck < 10000) return
      lastCheck = Date.now(); inFlight = true
      void authApi.restoreSession().then(async (restored) => {
        if (!active || currentSession.current?.user.id !== userId) return
        const roleChanged = restored?.user.role !== currentSession.current.user.role
        setSession(restored)
        if (restored?.user.role !== 'Admin') setView((current) => current === 'accounts' ? 'home' : current)
        if (roleChanged) setFamily([])
        if (restored && (roleChanged || (currentView.current === 'family' && Date.now() - familyLoadedAt.current >= 120000))) await refreshFamily()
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
      setView('home')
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
      setOccasions(memorialEvents)
      setSession(null)
    }
  }

  const saveMember = async (member: FamilyMemberDraft) => {
    const id = await saveFamilyMember(member)
    try { setFamily(await loadFamily()); setFamilyError('') }
    catch (error) { setFamilyError(error instanceof Error ? error.message : 'Đã lưu hồ sơ nhưng chưa tải lại được dữ liệu.') }
    return id
  }

  const toggleMemberHidden = async (memberId: string, hidden: boolean) => {
    await setMemberHidden(memberId, hidden)
    try { setFamily(await loadFamily()); setFamilyError('') }
    catch (error) { setFamilyError(error instanceof Error ? error.message : 'Đã cập nhật trạng thái ẩn nhưng chưa tải lại được dữ liệu.') }
  }

  if (invitation) return <ActivateAccountPage invitation={invitation} onComplete={(result) => { setSession(result); setInvitation(null); setView('home') }} onCancel={() => { authApi.clearSession(); currentSession.current = null; setSession(null); setFamily([]); setInvitation(null); setAuthError(''); setView('login') }} />
  if (checkingSession) return <main style={{ padding: 32 }}>Đang kiểm tra phiên đăng nhập…</main>
  if (view === 'login') {
    return <AuthPage onHome={() => setView('landing')} onSubmit={submitAuth} error={authError} />
  }
  if (!session) return <LandingPage onLogin={() => { setAuthError(''); setView('login') }} />
  if (view === 'accounts') return session.user.role === 'Admin' ? <AccountsPage user={session.user} onNavigate={setView} onLogout={() => { void logout() }} onPermissionsChanged={refreshPermissions} /> : <main>Bạn không có quyền quản trị tài khoản. <button type="button" onClick={() => setView('home')}>Về trang chủ</button></main>
  if (view === 'home') return <HomePage user={session.user} family={family} occasions={occasions} onUpdateOccasion={updateOccasion} onNavigate={setView} onLogout={() => { void logout() }} />
  if (view === 'calendar') return <CalendarPage user={session.user} family={family} occasions={occasions} onNavigate={setView} onLogout={() => { void logout() }} />
  if (view === 'preparation') return <PreparationPage user={session.user} occasions={occasions} onUpdateOccasion={updateOccasion} onNavigate={setView} onLogout={() => { void logout() }} />
  if (view === 'family') return <FamilyPage user={session.user} members={family} error={familyError} onSaveMember={saveMember} onToggleHidden={toggleMemberHidden} onNavigate={setView} onLogout={() => { void logout() }} />
  return <LandingPage onLogin={() => setView('login')} />
}
