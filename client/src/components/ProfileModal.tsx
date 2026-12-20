import { useRef, useState } from 'react'
import avatarDefaultIcon from '../assets/images/home/icons/avatar-default.svg'
import { v2AuthApi, type V2User } from '../lib/v2Api'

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
  onChangePassword,
}: {
  user: ProfileModalUser
  onClose: () => void
  onSaved: (updated: V2User) => void
  onChangePassword: () => void
}) {
  const [editing, setEditing] = useState(false)
  const [fullName, setFullName] = useState(user.full_name ?? '')
  const [phone, setPhone] = useState(user.phone ?? '')
  const [avatar, setAvatar] = useState<string | null>(user.avatar_path ?? null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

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

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (saving) return
    if (fullName.trim().length < 2) {
      setError('Họ và tên cần từ 2 ký tự trở lên.')
      return
    }
    setSaving(true)
    setError('')
    try {
      const res = await v2AuthApi.updateProfile({
        full_name: fullName.trim(),
        phone: phone.trim() || null,
        avatar_path: avatar,
      })
      onSaved(res.user)
      setEditing(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không cập nhật được hồ sơ.')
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
            <h2 id="profile-modal-title">Hồ sơ tài khoản</h2>
          </div>
          {!editing && (
            <button
              type="button"
              title="Chỉnh sửa hồ sơ cá nhân"
              aria-label="Chỉnh sửa hồ sơ cá nhân"
              onClick={() => {
                setFullName(user.full_name ?? '')
                setPhone(user.phone ?? '')
                setAvatar(user.avatar_path ?? null)
                setError('')
                setEditing(true)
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

        {editing ? (
          <form className="mt-4 space-y-3" onSubmit={submit}>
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
              <button type="button" className="is-secondary" disabled={saving} onClick={() => setEditing(false)}>
                Hủy
              </button>
              <button type="submit" disabled={saving}>
                {saving ? 'Đang lưu…' : 'Lưu thay đổi'}
              </button>
            </div>
          </form>
        ) : (
          <>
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
                  onClose()
                  onChangePassword()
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
