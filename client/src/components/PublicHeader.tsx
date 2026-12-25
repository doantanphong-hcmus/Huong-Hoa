import { useEffect, useRef, useState } from 'react'
import avatarDefaultIcon from '../assets/images/home/icons/avatar-default.svg'
import chevronDownIcon from '../assets/images/home/icons/chevron-down.svg'
import closeIcon from '../assets/images/landing/icons/close.svg'
import menuIcon from '../assets/images/landing/icons/menu.svg'
import type { V2User } from '../lib/v2Api'
import ProfileModal from './ProfileModal'

export interface PublicHeaderUser {
  id?: string
  full_name?: string | null
  email?: string | null
  phone?: string | null
  avatar_path?: string | null
}

export type LandingSectionId = 'top' | 'features' | 'story' | 'how-it-works' | 'faq'

export interface PublicHeaderProps {
  active?: 'landing' | 'services' | 'families'
  user?: PublicHeaderUser | null
  onTop: () => void
  onSelectSlide: (index: number) => void
  onSelectSection?: (section: LandingSectionId) => void
  onServices: () => void
  onFamilies?: () => void
  onLogin: () => void
  onSignup: () => void
  onLogout?: () => void
  onChangePassword?: () => void
  onProfileUpdated?: (user: V2User) => void
}

export default function PublicHeader({
  active = 'landing',
  user,
  onTop,
  onSelectSlide,
  onSelectSection,
  onServices,
  onFamilies,
  onLogin,
  onSignup,
  onLogout,
  onChangePassword,
  onProfileUpdated,
}: PublicHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [profileMenuOpen, setProfileMenuOpen] = useState(false)
  const [profileModalOpen, setProfileModalOpen] = useState(false)
  const dropdownRef = useRef<HTMLDivElement>(null)
  const userName = user?.full_name?.trim() || user?.email?.split('@')[0] || ''

  useEffect(() => {
    if (!profileMenuOpen) return undefined
    const onOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false)
      }
    }
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setProfileMenuOpen(false)
    }
    document.addEventListener('mousedown', onOutside)
    document.addEventListener('keydown', onEsc)
    return () => {
      document.removeEventListener('mousedown', onOutside)
      document.removeEventListener('keydown', onEsc)
    }
  }, [profileMenuOpen])

  const handleSection = (section: LandingSectionId, fallbackIndex: number) => {
    setMenuOpen(false)
    if (onSelectSection) {
      onSelectSection(section)
      return
    }
    onSelectSlide(fallbackIndex)
  }

  return (
    <>
      <header className="header">
        <button
          className="brand"
          type="button"
          aria-label="Hương Hỏa — Về đầu trang"
          onClick={() => {
            setMenuOpen(false)
            onTop()
          }}
        >
          <span className="brand__name">Hương Hỏa</span>
          <span className="brand__rule" />
          <span className="brand__tagline">GÌN GIỮ<br />NẾP NHÀ VIỆT</span>
        </button>

        <nav className={menuOpen ? 'nav nav--open' : 'nav'} aria-label="Điều hướng chính">
          {(active === 'landing' || active === 'services') && (
            <>
              <button type="button" onClick={() => handleSection('features', 0)}>TÍNH NĂNG</button>
              <button type="button" onClick={() => handleSection('story', 1)}>CÂU CHUYỆN</button>
              <button type="button" onClick={() => handleSection('how-it-works', 2)}>CÁCH DÙNG</button>
              <button
                type="button"
                className={active === 'services' ? 'is-active' : undefined}
                aria-current={active === 'services' ? 'page' : undefined}
                onClick={() => {
                  setMenuOpen(false)
                  onServices()
                }}
              >
                DỊCH VỤ
              </button>
            </>
          )}
          {active === 'families' && (
            <>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false)
                  onTop()
                }}
              >
                TRANG CHỦ
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false)
                  onServices()
                }}
              >
                DỊCH VỤ
              </button>
            </>
          )}

          <div className="nav__mobile-actions">
            {user ? (
              <>
                <button
                  className="button button--primary"
                  type="button"
                  onClick={() => {
                    setMenuOpen(false)
                    if (active === 'landing') onFamilies?.()
                    else onTop()
                  }}
                >
                  {active === 'landing' ? 'Gia phả' : '← Quay về'}
                </button>
                {onLogout && (
                  <button
                    className="button button--danger-outline"
                    type="button"
                    onClick={() => {
                      setMenuOpen(false)
                      onLogout()
                    }}
                  >
                    Đăng xuất
                  </button>
                )}
              </>
            ) : (
              <>
                <button
                  className="button button--primary"
                  type="button"
                  onClick={() => {
                    setMenuOpen(false)
                    onSignup()
                  }}
                >
                  Đăng ký
                </button>
                <button
                  className="button button--outline"
                  type="button"
                  onClick={() => {
                    setMenuOpen(false)
                    onLogin()
                  }}
                >
                  Đăng nhập
                </button>
              </>
            )}
          </div>
        </nav>

        <div className="header__actions">
          {user ? (
            <>
              <button
                type="button"
                onClick={active === 'landing' ? onFamilies : onTop}
                className="h-10 rounded-[10px] px-4 text-sm font-semibold border border-green bg-green hover:bg-green-deep transition cursor-pointer"
                style={{ color: '#fff9e9' }}
              >
                {active === 'landing' ? 'Gia phả' : '← Quay về'}
              </button>

              <div className="home-account__group home-account__group--profile" ref={dropdownRef}>
                <button
                  type="button"
                  className={`home-account__profile${profileMenuOpen ? ' is-open' : ''}`}
                  aria-expanded={profileMenuOpen}
                  aria-haspopup="menu"
                  onClick={() => setProfileMenuOpen((v) => !v)}
                  aria-label={`Mở tài khoản của ${userName}`}
                >
                  <span
                    className="home-account__avatar"
                    style={user.avatar_path ? { background: 'transparent', padding: 0, border: '1px solid #c8b994' } : undefined}
                  >
                    <img
                      src={user.avatar_path || avatarDefaultIcon}
                      alt=""
                      className={user.avatar_path ? 'h-full w-full rounded-full object-cover' : undefined}
                    />
                  </span>
                  <span className="home-account__name">{userName}</span>
                  <img className="home-account__chevron" src={chevronDownIcon} alt="" />
                </button>

                <div
                  className={`home-account__dropdown${profileMenuOpen ? ' is-open' : ''}`}
                  role="menu"
                  aria-hidden={!profileMenuOpen}
                  inert={!profileMenuOpen}
                >
                  <div className="home-account__meta">
                    <strong>{user.full_name || userName}</strong>
                    {user.email && <span>{user.email}</span>}
                  </div>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setProfileMenuOpen(false)
                      setProfileModalOpen(true)
                    }}
                  >
                    Hồ sơ tài khoản
                  </button>
                  {onLogout && (
                    <>
                      <hr />
                      <button
                        type="button"
                        role="menuitem"
                        className="is-danger"
                        onClick={() => {
                          setProfileMenuOpen(false)
                          onLogout()
                        }}
                      >
                        Đăng xuất
                      </button>
                    </>
                  )}
                </div>
              </div>
            </>
          ) : (
            <>
              <button className="button button--primary" type="button" onClick={onSignup}>Đăng ký</button>
              <button className="button button--outline" type="button" onClick={onLogin}>Đăng nhập</button>
            </>
          )}
          <button
            className="icon-button header__menu"
            type="button"
            aria-expanded={menuOpen}
            aria-label={menuOpen ? 'Đóng menu' : 'Mở menu'}
            onClick={() => setMenuOpen(!menuOpen)}
          >
            <img src={menuOpen ? closeIcon : menuIcon} alt="" />
          </button>
        </div>
      </header>

      {profileModalOpen && user && (
        <ProfileModal
          user={{
            id: user.id ?? '',
            email: user.email ?? null,
            full_name: user.full_name ?? null,
            phone: user.phone ?? null,
            avatar_path: user.avatar_path ?? null,
          }}
          onClose={() => setProfileModalOpen(false)}
          onSaved={(updated) => {
            setProfileModalOpen(false)
            onProfileUpdated?.(updated)
          }}
          onChangePassword={() => {
            setProfileModalOpen(false)
            onChangePassword?.()
          }}
        />
      )}
    </>
  )
}
