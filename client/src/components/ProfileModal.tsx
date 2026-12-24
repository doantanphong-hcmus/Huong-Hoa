import { useRef, useState } from 'react'
import avatarDefaultIcon from '../assets/images/home/icons/avatar-default.svg'
import { evaluatePasswordStrength } from '../features/v2/formUx'
import { V2ApiError, v2AuthApi, type V2User } from '../lib/v2Api'

async function resizeAvatarDataUrl(file: File, maxDim = 256): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ''))
    reader.onerror = () => reject(new Error('Không đọc được tệp ảnh.'))
    reader.readAsDataURL(file)
  })
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image()
    el.onload = () => resolve(el)
    el.onerror = () => reject(new Error('Tệp ảnh không hợp lệ.'))
    el.src = dataUrl
  })
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height))
  const w = Math.max(1, Math.round(img.width * scale))
  const h = Math.max(1, Math.round(img.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return dataUrl
  ctx.drawImage(img, 0, 0, w, h)
  return canvas.toDataURL('image/jpeg', 0.85)
}

function EyeIcon({ visible }: { visible: boolean }) {
  if (visible) {
    return (
      <svg viewBox="0 0 24 24" className="h-5 w-5 fill-none stroke-[#344527]" strokeWidth="1.6" aria-hidden="true">
        <path d="M3 3l18 18" />
        <path d="M10.6 10.6a2.5 2.5 0 0 0 3.5 3.5" />
        <path d="M9.4 5.5A10.4 10.4 0 0 1 12 5c6.1 0 9.6 7 9.6 7a16.8 16.8 0 0 1-3.3 4.3" />
        <path d="M6.2 6.8A16.5 16.5 0 0 0 2.4 12s3.5 7 9.6 7a10 10 0 0 0 4.5-1.1" />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 fill-none stroke-[#344527]" strokeWidth="1.6" aria-hidden="true">
      <path d="M2.4 12s3.5-6 9.6-6 9.6 6 9.6 6-3.5 6-9.6 6-9.6-6-9.6-6Z" />
      <circle cx="12" cy="12" r="2.7" />
    </svg>
  )
}

export interface ProfileModalUser {
  id: string
  email: string | null
  full_name: string | null
  phone?: string | null
  avatar_path?: string | null
  family_name?: string
  role?: 'Admin' | 'Member'
}

export default function ProfileModal({
  user,
  onClose,
  onSaved,
}: {
  user: ProfileModalUser
  onClose: () => void
  onSaved: (updated: V2User) => void
  onChangePassword?: () => void
}) {
  const [mode, setMode] = useState<'view' | 'edit' | 'password'>('view')
  const [fullName, setFullName] = useState(user.full_name ?? '')
  const [phone, setPhone] = useState(user.phone ?? '')
  const [avatar, setAvatar] = useState<string | null>(user.avatar_path ?? null)

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showCurrent, setShowCurrent] = useState(false)
  const [showNew, setShowNew] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)

  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  const strength = evaluatePasswordStrength(newPassword)

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setError('Vui lòng chọn tệp hình ảnh (JPG, PNG, WebP).')
      return
    }
    try {
      setAvatar(await resizeAvatarDataUrl(file))
      setError('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không xử lý được ảnh.')
    }
  }

  const submitProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    if (saving) return
    if (fullName.trim().length < 2) {
      setError('Họ và tên cần từ 2 ký tự trở lên.')
      return
    }
    const cleanPhone = phone.replace(/[\s.-]+/g, '').trim()
    const vnPhone = cleanPhone.startsWith('+84') ? `0${cleanPhone.slice(3)}` : cleanPhone
    if (vnPhone && !/^0(3|5|7|8|9)\d{8}$/.test(vnPhone)) {
      setError('Số điện thoại Việt Nam không hợp lệ (gồm 10 chữ số, ví dụ: 0901234567).')
      return
    }
    setSaving(true)
    setError('')
    try {
      const res = await v2AuthApi.updateProfile({
        full_name: fullName.trim(),
        phone: vnPhone || null,
        avatar_path: avatar,
      })
      onSaved(res.user)
      setMode('view')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không cập nhật được hồ sơ.')
    } finally {
      setSaving(false)
    }
  }

  const submitPassword = async (e: React.FormEvent) => {
    e.preventDefault()
    if (saving) return
    if (!currentPassword) {
      setError('Vui lòng nhập mật khẩu hiện tại.')
      return
    }
    if (newPassword.length < 8 || !/[A-Za-zÀ-ỹ]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
      setError('Mật khẩu mới cần tối thiểu 8 ký tự, gồm cả chữ cái và chữ số.')
      return
    }
    if (newPassword !== confirmPassword) {
      setError('Mật khẩu nhập lại chưa khớp.')
      return
    }
    setSaving(true)
    setError('')
    try {
      await v2AuthApi.changePassword({
        current_password: currentPassword,
        password: newPassword,
        confirm_password: confirmPassword,
      })
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setNotice('Đã đổi mật khẩu thành công.')
      setMode('view')
    } catch (err) {
      if (err instanceof V2ApiError) setError(err.message)
      else setError(err instanceof Error ? err.message : 'Chưa đổi được mật khẩu.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="home-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !saving) onClose()
      }}
    >
      <div className="home-modal">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="home-modal__eyebrow">TÀI KHOẢN CÁ NHÂN</p>
            <h2 id="profile-modal-title">
              {mode === 'password' ? 'Đổi mật khẩu' : mode === 'edit' ? 'Chỉnh sửa hồ sơ' : 'Hồ sơ tài khoản'}
            </h2>
          </div>
          {mode === 'view' && (
            <button
              type="button"
              title="Chỉnh sửa hồ sơ cá nhân"
              aria-label="Chỉnh sửa hồ sơ cá nhân"
              onClick={() => {
                setFullName(user.full_name ?? '')
                setPhone(user.phone ?? '')
                setAvatar(user.avatar_path ?? null)
                setError('')
                setNotice('')
                setMode('edit')
              }}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-gold-border bg-cream-surface text-green hover:bg-[#efe6cf] cursor-pointer"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4 fill-none stroke-current" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
              </svg>
            </button>
          )}
        </div>

        {mode === 'edit' && (
          <form className="mt-4 space-y-3" onSubmit={submitProfile}>
            <div className="flex items-center gap-4 pb-3 border-b border-[#e5d8b8]">
              <img
                src={avatar || avatarDefaultIcon}
                alt=""
                className="h-14 w-14 rounded-full object-cover border border-gold-border bg-cream-surface"
              />
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => { void handleFile(e) }}
                />
                <button
                  type="button"
                  className="onb-btn onb-btn--ghost onb-btn--sm"
                  onClick={() => fileRef.current?.click()}
                >
                  Tải ảnh đại diện
                </button>
                {avatar && (
                  <button
                    type="button"
                    className="onb-link onb-link--danger text-xs"
                    onClick={() => setAvatar(null)}
                  >
                    Xóa ảnh
                  </button>
                )}
              </div>
            </div>

            <label className="onb-field">
              Họ và tên *
              <input
                autoFocus
                className="w-full"
                value={fullName}
                onChange={(e) => { setFullName(e.target.value); setError('') }}
              />
            </label>

            <label className="onb-field">
              Số điện thoại
              <input
                type="tel"
                className="w-full"
                placeholder="Ví dụ: 0901234567"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </label>

            {error && <p className="onb-error" role="alert">{error}</p>}
            <div className="home-modal__actions">
              <button type="button" className="is-secondary" disabled={saving} onClick={() => setMode('view')}>
                Hủy
              </button>
              <button type="submit" disabled={saving}>
                {saving ? 'Đang lưu…' : 'Lưu thay đổi'}
              </button>
            </div>
          </form>
        )}

        {mode === 'password' && (
          <form className="mt-4 space-y-3" noValidate onSubmit={submitPassword}>
            <label className="onb-field">
              <span>Mật khẩu hiện tại *</span>
              <div className="relative flex items-center">
                <input
                  type={showCurrent ? 'text' : 'password'}
                  autoFocus
                  className="w-full pr-11"
                  placeholder="Nhập mật khẩu đang dùng"
                  value={currentPassword}
                  onChange={(e) => { setCurrentPassword(e.target.value); setError('') }}
                />
                <button
                  type="button"
                  onClick={() => setShowCurrent((v) => !v)}
                  aria-label={showCurrent ? 'Ẩn mật khẩu hiện tại' : 'Hiện mật khẩu hiện tại'}
                  className="absolute right-3 p-1 rounded hover:bg-black/5 cursor-pointer bg-transparent border-0"
                >
                  <EyeIcon visible={showCurrent} />
                </button>
              </div>
            </label>

            <label className="onb-field">
              <span>Mật khẩu mới *</span>
              <div className="relative flex items-center">
                <input
                  type={showNew ? 'text' : 'password'}
                  className="w-full pr-11"
                  placeholder="Tối thiểu 8 ký tự (chữ & số)"
                  value={newPassword}
                  onChange={(e) => { setNewPassword(e.target.value); setError('') }}
                />
                <button
                  type="button"
                  onClick={() => setShowNew((v) => !v)}
                  aria-label={showNew ? 'Ẩn mật khẩu mới' : 'Hiện mật khẩu mới'}
                  className="absolute right-3 p-1 rounded hover:bg-black/5 cursor-pointer bg-transparent border-0"
                >
                  <EyeIcon visible={showNew} />
                </button>
              </div>
              {newPassword && (
                <div className="password-meter">
                  <div className="password-meter__bar">
                    <div className={`password-meter__fill password-meter__fill--${Math.max(1, strength.score)}`} />
                  </div>
                  <span className="password-meter__label">
                    Độ mạnh: <strong>{strength.label}</strong> · {strength.rules.map((r) => `${r.ok ? '✓' : '○'} ${r.text}`).join(' · ')}
                  </span>
                </div>
              )}
            </label>

            <label className="onb-field">
              <span>Nhập lại mật khẩu mới *</span>
              <div className="relative flex items-center">
                <input
                  type={showConfirm ? 'text' : 'password'}
                  className="w-full pr-11"
                  placeholder="Nhập lại mật khẩu mới"
                  value={confirmPassword}
                  onChange={(e) => { setConfirmPassword(e.target.value); setError('') }}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm((v) => !v)}
                  aria-label={showConfirm ? 'Ẩn mật khẩu nhập lại' : 'Hiện mật khẩu nhập lại'}
                  className="absolute right-3 p-1 rounded hover:bg-black/5 cursor-pointer bg-transparent border-0"
                >
                  <EyeIcon visible={showConfirm} />
                </button>
              </div>
            </label>

            {error && <p className="onb-error" role="alert">{error}</p>}
            <div className="home-modal__actions">
              <button type="button" className="is-secondary" disabled={saving} onClick={() => { setError(''); setMode('view') }}>
                Hủy
              </button>
              <button type="submit" disabled={saving}>
                {saving ? 'Đang cập nhật…' : 'Xác nhận đổi mật khẩu'}
              </button>
            </div>
          </form>
        )}

        {mode === 'view' && (
          <>
            {notice && <p className="v2-notice mt-3" role="status">{notice}</p>}
            <dl className="home-modal__details">
              <div>
                <dt>Ảnh đại diện</dt>
                <dd className="flex justify-end">
                  <img
                    src={user.avatar_path || avatarDefaultIcon}
                    alt=""
                    className="h-11 w-11 rounded-full object-cover border border-gold-border bg-cream-surface"
                  />
                </dd>
              </div>
              <div><dt>Họ và tên</dt><dd>{user.full_name?.trim() || 'Chưa cập nhật'}</dd></div>
              <div><dt>Email</dt><dd>{user.email || 'Chưa cập nhật'}</dd></div>
              <div><dt>Số điện thoại</dt><dd>{user.phone?.trim() || 'Chưa cập nhật'}</dd></div>
              {user.family_name && <div><dt>Gia phả đang mở</dt><dd>{user.family_name}</dd></div>}
              {user.role && (
                <div><dt>Vai trò</dt><dd>{user.role === 'Admin' ? 'Quản trị gia đình' : 'Thành viên gia đình'}</dd></div>
              )}
            </dl>
            <div className="home-modal__actions">
              <button type="button" className="is-secondary" autoFocus onClick={onClose}>Đóng</button>
              <button
                type="button"
                onClick={() => {
                  setError('')
                  setNotice('')
                  setMode('password')
                }}
              >
                Đổi mật khẩu
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
