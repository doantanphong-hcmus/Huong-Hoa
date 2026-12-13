import { useEffect, useRef, useState } from 'react'
import bellIcon from '../assets/images/home/icons/bell.svg'
import avatarIcon from '../assets/images/home/icons/avatar-default.svg'
import chevronDownIcon from '../assets/images/home/icons/chevron-down.svg'
import type { AuthUser } from '../lib/api'
import type { AppSection, Navigate } from '../types/app'

function HomeBrand() {
  return (
    <div className="home-brand" aria-label="Hương Hỏa — Gìn giữ nếp nhà Việt">
      <span className="home-brand__name">Hương Hỏa</span>
      <span className="home-brand__rule" />
      <span className="home-brand__tagline">GÌN GIỮ<br />NẾP NHÀ VIỆT</span>
    </div>
  )
}

const appNavigation = [
  ['home', 'Trang chủ'],
  ['calendar', 'Lịch giỗ'],
  ['preparation', 'Chuẩn bị'],
  ['family', 'Gia đình'],
  ['memories', 'Ký ức'],
] as const satisfies ReadonlyArray<readonly [AppSection | 'memories', string]>

interface AppHeaderProps {
  user: AuthUser
  active: AppSection
  onNavigate: Navigate
  onLogout: () => void
}

export default function AppHeader({ user, active, onNavigate, onLogout }: AppHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const accountRef = useRef<HTMLDivElement>(null)
  const storedUser = user
  const displayName = storedUser?.full_name?.trim() || storedUser?.email || 'Tấn Phong'

  useEffect(() => {
    if (!menuOpen) return undefined
    const handleOutsideClick = (event: MouseEvent) => {
      if (accountRef.current && !accountRef.current.contains(event.target as Node)) {
        setMenuOpen(false)
      }
    }
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('mousedown', handleOutsideClick)
    document.addEventListener('keydown', handleEscape)
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick)
      document.removeEventListener('keydown', handleEscape)
    }
  }, [menuOpen])

  return (
    <header className={`home-header${storedUser?.role === 'Admin' ? ' home-header--admin' : ''}`}>
      <HomeBrand />
      <nav className="home-nav" aria-label="Điều hướng chính">
        {appNavigation.map(([view, label]) => (
          <button className={active === view ? 'is-active' : ''} type="button" key={view} onClick={() => view !== 'memories' && onNavigate(view)}>{label}</button>
        ))}
        {storedUser?.role === 'Admin' && <button className={active === 'accounts' ? 'is-active' : ''} type="button" onClick={() => onNavigate('accounts')}>Quản trị tài khoản</button>}
      </nav>
      <div className="home-account" ref={accountRef}>
        <button className="home-account__bell" type="button" aria-label="Thông báo"><img src={bellIcon} alt="" /></button>
        <span className="home-account__rule" />
        <button
          className={`home-account__profile${menuOpen ? ' is-open' : ''}`}
          type="button"
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          onClick={() => setMenuOpen((open) => !open)}
          aria-label={`Mở tài khoản của ${displayName}`}
        >
          <span className="home-account__avatar"><img src={avatarIcon} alt="" /></span>
          <span className="home-account__name">{displayName}</span>
          <img className="home-account__chevron" src={chevronDownIcon} alt="" />
        </button>
        {menuOpen && (
          <div className="home-account__dropdown" role="menu">
            <div className="home-account__meta">
              <strong>{displayName}</strong>
              {storedUser?.email && <span>{storedUser.email}</span>}
              {storedUser?.family_name && <span>Gia phả: {storedUser.family_name}</span>}
              <span>{storedUser?.role === 'Admin' ? 'Admin · Quản lý gia đình' : 'Member · Chỉ xem'}</span>
            </div>
            <button type="button" role="menuitem" onClick={() => { setMenuOpen(false); onNavigate('pickFamily') }}>Đổi gia phả</button>
            <button type="button" role="menuitem" onClick={() => setMenuOpen(false)}>Hồ sơ tài khoản</button>
            <button type="button" role="menuitem" onClick={() => setMenuOpen(false)}>Cài đặt gia đình</button>
            <hr />
            <button
              type="button"
              role="menuitem"
              className="is-danger"
              onClick={() => {
                setMenuOpen(false)
                onLogout()
              }}
            >
              Đăng xuất
            </button>
          </div>
        )}
      </div>
    </header>
  )
}
