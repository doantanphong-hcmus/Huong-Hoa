import { useEffect, useState } from 'react'
import AuthPage from '../features/auth/AuthPage'
import CalendarPage from '../features/calendar/CalendarPage'
import FamilyPage from '../features/family/FamilyPage'
import HomePage from '../features/home/HomePage'
import LandingPage from '../features/landing/LandingPage'
import PreparationPage from '../features/preparation/PreparationPage'
import { memorialEvents } from '../data/calendar'
import { loadFamily, saveFamilyMember, setMemberHidden } from '../data/familyStore'
import type { FamilyMemberDraft, FamilyMemberRecord } from '../data/familyStore'
import { authApi } from '../lib/api'
import type { AuthSession } from '../lib/api'
import type { AppView, UpdateOccasion } from '../types/app'

export default function App() {
  const [view, setView] = useState<AppView>('landing')
  const [session, setSession] = useState<AuthSession | null>(null)
  const [checkingSession, setCheckingSession] = useState(true)
  const [authError, setAuthError] = useState('')
  const [authNotice, setAuthNotice] = useState('')
  const [family, setFamily] = useState<FamilyMemberRecord[]>([])
  const [familyError, setFamilyError] = useState('')
  const [occasions, setOccasions] = useState(memorialEvents)
  const userId = session?.user.id
  const updateOccasion: UpdateOccasion = (date, updater) => setOccasions((items) => items.map((item) => item.date === date ? updater(item) : item))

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
    if (!userId) { setFamily([]); return }
    let active = true
    void loadFamily().then((members) => {
      if (active) { setFamily(members); setFamilyError('') }
    }).catch((error: unknown) => {
      if (active) setFamilyError(error instanceof Error ? error.message : 'Không tải được dữ liệu gia phả.')
    })
    return () => { active = false }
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

  if (checkingSession) return <main style={{ padding: 32 }}>Đang kiểm tra phiên đăng nhập…</main>
  if (!session && view !== 'login' && view !== 'register') return <LandingPage onLogin={() => { setAuthError(''); setAuthNotice(''); setView('login') }} />
  if (view === 'login' || view === 'register') {
    return <AuthPage mode={view} onHome={() => setView('landing')} onSwitch={() => { setAuthError(''); setAuthNotice(''); setView(view === 'login' ? 'register' : 'login') }} onSubmit={submitAuth} error={authError} notice={authNotice} />
  }
  if (view === 'home') return <HomePage occasions={occasions} onUpdateOccasion={updateOccasion} onNavigate={setView} onLogout={() => { void logout() }} />
  if (view === 'calendar') return <CalendarPage occasions={occasions} onNavigate={setView} onLogout={() => { void logout() }} />
  if (view === 'preparation') return <PreparationPage occasions={occasions} onUpdateOccasion={updateOccasion} onNavigate={setView} onLogout={() => { void logout() }} />
  if (view === 'family') return <FamilyPage members={family} error={familyError} isAdmin onSaveMember={saveMember} onToggleHidden={toggleMemberHidden} onNavigate={setView} onLogout={() => { void logout() }} />
  return <LandingPage onLogin={() => setView('login')} />
}
