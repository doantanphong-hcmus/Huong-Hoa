import { useEffect, useState } from 'react'
import AccountsPage from '../features/accounts/AccountsPage'
import ActivateAccountPage from '../features/accounts/ActivateAccountPage'
import '../styles/accounts.css'
import AuthPage from '../features/auth/AuthPage'
import CalendarPage from '../features/calendar/CalendarPage'
import FamilyPage from '../features/family/FamilyPage'
import HomePage from '../features/home/HomePage'
import LandingPage from '../features/landing/LandingPage'
import PreparationPage from '../features/preparation/PreparationPage'
import type { MemorialEvent } from '../types/app'
import { apiRequest } from '../lib/api'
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
  const userId = session?.user.id
  const updateOccasion: UpdateOccasion = (id, updater) => setOccasions((items) => items.map((item) => (item.id ?? item.date) === id ? updater(item) : item))

  useEffect(() => {
    if (invitation) { window.history.replaceState(null, '', window.location.pathname); setCheckingSession(false); return }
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
  }, [invitation])

  useEffect(() => {
    if (!userId) { setFamily([]); return }
    let active = true
    void loadFamily().then((members) => {
      if (active) { setFamily(members); setFamilyError('') }
    }).catch((error: unknown) => {
      if (active) setFamilyError(error instanceof Error ? error.message : 'Không tải được dữ liệu gia phả.')
    })
    return () => { active = false }
  }, [userId])

  useEffect(() => {
    if (!userId) { setOccasions([]); return }
    let active = true
    setCalendarLoading(true)
    setCalendarFailed(false)
    setCalendarError('')
    const years = Array.from(new Set([calendarYear, new Date().getFullYear(), new Date().getFullYear() + 1]))
    void Promise.all(years.map((year) => apiRequest<{ events: MemorialEvent[], warnings: string[] }>(`/api/family/memorials?year=${year}`))).then((results) => {
      if (!active) return
      const events = Array.from(new Map(results.flatMap((r) => r.events).map((e) => [e.id, e])).values()).sort((a, b) => a.date.localeCompare(b.date))
      setOccasions((old) => events.map((e) => { const previous = old.find((p) => p.id === e.id); return previous ? { ...e, tasks: previous.tasks, households: previous.households } : e }))
      setCalendarWarnings(Array.from(new Set(results.flatMap((r) => r.warnings))))
    }).catch((error: unknown) => { if (active) { setCalendarFailed(true); setCalendarError(error instanceof Error ? error.message : 'Không tải được lịch giỗ.') } }).finally(() => { if (active) setCalendarLoading(false) })
    return () => { active = false }
  }, [userId, family, calendarYear])

  const refreshPermissions = async () => {
    const restored = await authApi.restoreSession()
    setSession(restored)
    if (restored?.user.role !== 'Admin') setView((current) => current === 'accounts' ? 'home' : current)
  }
  useEffect(() => {
    if (!userId) return
    let active = true
    const refresh = () => { void authApi.restoreSession().then((restored) => {
      if (!active) return
      setSession(restored)
      if (restored?.user.role !== 'Admin') setView((current) => current === 'accounts' ? 'home' : current)
      if (restored) void loadFamily().then((data) => { if (active) setFamily(data) }).catch(() => {})
    }).catch(() => {}) }
    const ended = (event: Event) => { setSession(null); setFamily([]); setOccasions([]); setView('login'); setAuthError((event as CustomEvent<string>).detail) }
    window.addEventListener('focus', refresh)
    window.addEventListener('huong-hoa-session-ended', ended)
    const timer = window.setInterval(refresh, 30000)
    return () => { active = false; window.clearInterval(timer); window.removeEventListener('focus', refresh); window.removeEventListener('huong-hoa-session-ended', ended) }
  }, [userId])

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
      setSession(null)
      setView('landing')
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

  if (invitation) return <ActivateAccountPage invitation={invitation} onComplete={(result) => { setSession(result); setInvitation(null); setView('home') }} onCancel={() => { setInvitation(null); setView('login') }} />
  if (checkingSession) return <main style={{ padding: 32 }}>Đang kiểm tra phiên đăng nhập…</main>
  if (!session && view !== 'login' && view !== 'register') return <LandingPage onLogin={() => { setAuthError(''); setAuthNotice(''); setView('login') }} />
  if (view === 'login' || view === 'register') {
    return <AuthPage mode={view} onHome={() => setView('landing')} onSwitch={() => { setAuthError(''); setAuthNotice(''); setView(view === 'login' ? 'register' : 'login') }} onSubmit={submitAuth} error={authError} notice={authNotice} />
  }
  const calendarStatus = (calendarLoading || calendarError || calendarWarnings.length > 0) && <aside style={{ position: 'fixed', bottom: 16, left: 16, right: 16, zIndex: 1000, maxHeight: 180, overflow: 'auto', padding: '12px 24px', background: '#fff9ed', color: '#563b24', border: '1px solid #c8b994', borderRadius: 8 }}>
    {calendarLoading ? <span role="status">Đang tải lịch giỗ…</span> : calendarError ? <span role="alert">{calendarError}</span> : <details>
      <summary>{calendarWarnings.length} hồ sơ cần bổ sung thông tin lịch giỗ — xem chi tiết</summary>
      <ul>{calendarWarnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>
      <button type="button" onClick={() => setView('family')}>Mở gia phả để bổ sung</button>
    </details>}
  </aside>
  if (view === 'accounts') return session?.user.role === 'Admin' ? <AccountsPage onNavigate={setView} onLogout={() => { void logout() }} onPermissionsChanged={refreshPermissions} /> : <main>Bạn không có quyền quản trị tài khoản. <button type="button" onClick={() => setView('home')}>Về trang chủ</button></main>
  if (view === 'home') return <>{calendarStatus}<HomePage calendarState={calendarLoading ? 'loading' : calendarFailed ? 'error' : 'ready'} onPlan={openPlan} occasions={occasions} onUpdateOccasion={updateOccasion} onNavigate={setView} onLogout={() => { void logout() }} /></>
  if (view === 'calendar') return <>{calendarStatus}<CalendarPage onPlan={openPlan} onYearChange={setCalendarYear} occasions={occasions} onNavigate={setView} onLogout={() => { void logout() }} /></>
  if (view === 'preparation') return <>{calendarStatus}<PreparationPage initialId={preparationId} occasions={occasions} onUpdateOccasion={updateOccasion} onNavigate={setView} onLogout={() => { void logout() }} /></>
  if (view === 'family') return <FamilyPage members={family} error={familyError} isAdmin={session?.user.role === 'Admin'} onSaveMember={saveMember} onToggleHidden={toggleMemberHidden} onNavigate={setView} onLogout={() => { void logout() }} />
  return <LandingPage onLogin={() => setView('login')} />
}
