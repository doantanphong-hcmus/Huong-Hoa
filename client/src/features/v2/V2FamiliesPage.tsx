import { useEffect, useRef, useState } from 'react'
import OnboardingShell from '../../components/OnboardingShell'
import type { PublicHeaderProps } from '../../components/PublicHeader'
import {
  v2FamiliesApi,
  type V2FamilySummary,
  type V2Role,
  type V2User,
} from '../../lib/v2Api'
import { CITIES, PROVINCES } from '../plans/checkout'

const ROLE_LABELS: Record<V2Role, string> = {
  owner: 'Trưởng tộc',
  admin: 'Quản trị',
  treasurer: 'Thủ quỹ',
  editor: 'Biên tập',
  member: 'Thành viên',
}

function FamilyAvatar({ name, avatarUrl }: { name: string; avatarUrl?: string | null }) {
  if (avatarUrl) {
    return (
      <span className="v2-family-avatar" aria-label={`Ảnh đại diện gia phả ${name}`}>
        <img
          src={avatarUrl}
          alt={name}
          className="h-9 w-[54px] rounded-[6px] object-cover block"
        />
      </span>
    )
  }
  return (
    <span className="v2-family-avatar" aria-label={`Biểu tượng gia phả ${name}`}>
      <svg viewBox="0 0 90 60" width="54" height="36" role="img" aria-hidden="true">
        <rect width="90" height="60" rx="6" fill="#da251d" />
        <polygon
          fill="#ffde00"
          points="45,12 49.4,25.5 63.6,25.5 52.1,33.9 56.5,47.4 45,39.1 33.5,47.4 37.9,33.9 26.4,25.5 40.6,25.5"
        />
      </svg>
    </span>
  )
}

async function resizeImageToDataUrl(file: File, maxDim = 256): Promise<string> {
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

export default function V2FamiliesPage({
  user,
  header,
  onSelectFamily,
  onCreateFamily,
}: {
  user: V2User
  header: PublicHeaderProps
  onSelectFamily: (family: V2FamilySummary) => void
  onCreateFamily: () => void
}) {
  const [families, setFamilies] = useState<V2FamilySummary[] | null>(null)
  const [joinOpen, setJoinOpen] = useState(false)
  const [joinCode, setJoinCode] = useState('')
  const [joinError, setJoinError] = useState('')
  const [joining, setJoining] = useState(false)

  const [editingFamily, setEditingFamily] = useState<V2FamilySummary | null>(null)
  const [editName, setEditName] = useState('')
  const [editLineage, setEditLineage] = useState('')
  const [editHometown, setEditHometown] = useState('')
  const [editAvatar, setEditAvatar] = useState<string | null>(null)
  const [editError, setEditError] = useState('')
  const [savingEdit, setSavingEdit] = useState(false)

  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const codeRef = useRef<HTMLInputElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const load = async () => {
    try {
      setError('')
      setFamilies(await v2FamiliesApi.list())
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tải được danh sách gia phả.')
    }
  }

  useEffect(() => {
    void load()
  }, [])

  useEffect(() => {
    if (joinOpen) {
      window.setTimeout(() => codeRef.current?.focus(), 40)
    }
  }, [joinOpen])

  const openEditModal = (f: V2FamilySummary) => {
    setEditingFamily(f)
    setEditName(f.name)
    setEditLineage(f.lineage_name ?? '')
    setEditHometown(f.hometown ?? '')
    setEditAvatar(f.avatar_url ?? null)
    setEditError('')
  }

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setEditError('Vui lòng chọn tệp hình ảnh (JPG, PNG, WebP).')
      return
    }
    try {
      const resized = await resizeImageToDataUrl(file)
      setEditAvatar(resized)
      setEditError('')
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Không xử lý được ảnh.')
    }
  }

  const submitEdit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingFamily || savingEdit) return
    if (editName.trim().length < 2) {
      setEditError('Tên gia đình / chi họ cần từ 2 ký tự trở lên.')
      return
    }
    setSavingEdit(true)
    setEditError('')
    try {
      await v2FamiliesApi.update(editingFamily.id, {
        name: editName.trim(),
        lineage_name: editLineage.trim() || null,
        hometown: editHometown || null,
        avatar_url: editAvatar,
      })
      setEditingFamily(null)
      setNotice(`Đã cập nhật thông tin gia phả ${editName.trim()}.`)
      await load()
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Không cập nhật được gia phả.')
    } finally {
      setSavingEdit(false)
    }
  }

  const submitJoin = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!joinCode.trim()) {
      setJoinError('Vui lòng nhập mã mời (ví dụ: HH-A1B2C3).')
      codeRef.current?.focus()
      return
    }
    setJoining(true)
    setJoinError('')
    try {
      const res = await v2FamiliesApi.joinByCode(joinCode.trim())
      setJoinCode('')
      setJoinOpen(false)
      setNotice(
        res.already_member
          ? `Bạn đã là thành viên của gia phả ${res.family.name}.`
          : `Đã tham gia gia phả ${res.family.name} thành công.`,
      )
      await load()
    } catch (err) {
      setJoinError(err instanceof Error ? err.message : 'Không tham gia được bằng mã này.')
      codeRef.current?.focus()
    } finally {
      setJoining(false)
    }
  }

  return (
    <OnboardingShell wide header={header}>
      <section className="v2-families" aria-labelledby="v2-picker-title">
        <div className="v2-families__head">
          <div>
            <p className="onb-eyebrow">XIN CHÀO, {user.full_name.toUpperCase()}</p>
            <h1 id="v2-picker-title">Không gian gia phả</h1>
          </div>
          <div className="v2-actions-row">
            <button
              type="button"
              className="onb-btn onb-btn--ghost"
              onClick={() => {
                setJoinError('')
                setJoinOpen(true)
              }}
            >
              Nhập mã mời
            </button>
            <button type="button" className="onb-btn" onClick={onCreateFamily}>
              + Tạo gia phả mới
            </button>
          </div>
        </div>

        {error && <p className="onb-error" role="alert">{error}</p>}
        {notice && <p className="v2-notice" role="status">{notice}</p>}
        {!families && !error && <p role="status">Đang tải danh sách gia phả…</p>}

        {families && families.length === 0 && (
          <div className="v2-empty-box">
            <h2>Bạn chưa tham gia gia phả nào</h2>
            <p>Khởi tạo gia phả mới cho dòng họ của bạn hoặc nhập mã mời từ người thân qua Zalo.</p>
            <div className="v2-actions-row justify-center mt-3.5">
              <button type="button" className="onb-btn" onClick={onCreateFamily}>
                + Tạo gia phả mới
              </button>
              <button type="button" className="onb-btn onb-btn--ghost" onClick={() => setJoinOpen(true)}>
                Nhập mã mời
              </button>
            </div>
          </div>
        )}

        {families && families.length > 0 && (
          <ul className="v2-family-grid">
            {families.map((f) => {
              const isAdmin = f.role === 'owner' || f.role === 'admin'
              const isLocked = f.membership_status === 'locked'
              return (
                <li key={f.id}>
                  <div
                    role="button"
                    tabIndex={isLocked ? -1 : 0}
                    aria-disabled={isLocked}
                    className={`v2-family-card${isLocked ? ' opacity-60 cursor-not-allowed' : ''}`}
                    onClick={() => { if (!isLocked) onSelectFamily(f) }}
                    onKeyDown={(e) => {
                      if (!isLocked && (e.key === 'Enter' || e.key === ' ')) {
                        e.preventDefault()
                        onSelectFamily(f)
                      }
                    }}
                  >
                    <div className="v2-family-card__top">
                      <FamilyAvatar name={f.name} avatarUrl={f.avatar_url} />
                      <div className="v2-family-card__badges">
                        <span className={isAdmin ? 'picker__role picker__role--admin' : 'picker__role'}>
                          {ROLE_LABELS[f.role]}
                        </span>
                        <span className="v2-badge v2-badge--pro">{f.plan_name}</span>
                      </div>
                    </div>

                    <div className="v2-family-card__body">
                      <strong>{f.name}</strong>
                      {f.hometown && <span className="v2-family-card__place">{f.hometown}</span>}
                    </div>

                    <div className="v2-family-card__foot">
                      <span>{f.member_count} hồ sơ · {f.active_seat_count} tài khoản</span>
                      <div className="flex items-center gap-1.5">
                        {isAdmin && (
                          <button
                            type="button"
                            title="Chỉnh sửa gia phả"
                            aria-label={`Chỉnh sửa ${f.name}`}
                            onClick={(e) => {
                              e.stopPropagation()
                              openEditModal(f)
                            }}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-gold-border bg-cream-surface text-green-forest hover:bg-[#efe6cf] cursor-pointer"
                          >
                            <svg viewBox="0 0 24 24" className="h-4 w-4 fill-none stroke-current" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                              <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                              <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                            </svg>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {editingFamily && (
        <div
          className="v2-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-family-modal-title"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !savingEdit) setEditingFamily(null)
          }}
        >
          <div className="w-full max-w-[600px] max-h-[90svh] overflow-y-auto rounded-2xl border border-gold-border bg-cream-card p-6 sm:p-7 shadow-2xl">
            <p className="onb-eyebrow">CHỈNH SỬA GIA PHẢ</p>
            <h2 id="edit-family-modal-title" className="mt-1.5 mb-4 font-serif font-medium text-2xl">
              {editingFamily.name}
            </h2>
            <form noValidate onSubmit={submitEdit} className="space-y-3">
              <div className="flex items-center gap-4 pb-3 border-b border-[#e5d8b8]">
                <FamilyAvatar name={editName || editingFamily.name} avatarUrl={editAvatar} />
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => { void handleAvatarChange(e) }}
                  />
                  <button
                    type="button"
                    className="onb-btn onb-btn--ghost onb-btn--sm"
                    onClick={() => fileRef.current?.click()}
                  >
                    Tải ảnh đại diện
                  </button>
                  {editAvatar && (
                    <button
                      type="button"
                      className="onb-link onb-link--danger text-xs"
                      onClick={() => setEditAvatar(null)}
                    >
                      Dùng mặc định
                    </button>
                  )}
                </div>
              </div>

              <label className="onb-field">
                Tên gia đình / Chi họ *
                <input
                  className="w-full min-w-0"
                  value={editName}
                  onChange={(e) => { setEditName(e.target.value); setEditError('') }}
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4">
                <label className="onb-field min-w-0">
                  Dòng họ
                  <input className="w-full min-w-0" value={editLineage} onChange={(e) => setEditLineage(e.target.value)} />
                </label>
                <label className="onb-field min-w-0">
                  Quê quán
                  <select className="province-select w-full min-w-0" value={editHometown} onChange={(e) => setEditHometown(e.target.value)}>
                    <option value="">Chọn tỉnh / thành phố</option>
                    <optgroup label="Thành phố">{CITIES.map((c) => <option key={c}>{c}</option>)}</optgroup>
                    <optgroup label="Tỉnh">{PROVINCES.map((p) => <option key={p}>{p}</option>)}</optgroup>
                  </select>
                </label>
              </div>

              {editError && <p className="onb-error" role="alert">{editError}</p>}

              <div className="v2-actions-row justify-end pt-2">
                <button
                  type="button"
                  className="onb-btn onb-btn--ghost"
                  disabled={savingEdit}
                  onClick={() => setEditingFamily(null)}
                >
                  Hủy
                </button>
                <button type="submit" className="onb-btn" disabled={savingEdit}>
                  {savingEdit ? 'Đang lưu…' : 'Lưu thay đổi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {joinOpen && (
        <div
          className="v2-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="join-family-modal-title"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !joining) setJoinOpen(false)
          }}
        >
          <div className="v2-modal">
            <p className="onb-eyebrow">THAM GIA GIA PHẢ</p>
            <h2 id="join-family-modal-title" className="mt-1.5 mb-2 font-serif font-medium">
              Nhập mã mời từ người thân
            </h2>
            <p className="onb-hint mb-4">
              Nhập mã có dạng <strong>HH-XXXXXX</strong> (hoặc dán nguyên tin nhắn mời từ Zalo).
            </p>
            <form noValidate onSubmit={submitJoin}>
              <label className="onb-field">
                Mã mời gia phả
                <input
                  ref={codeRef}
                  className={joinError ? 'is-invalid' : ''}
                  placeholder="Ví dụ: HH-A1B2C3"
                  value={joinCode}
                  onChange={(e) => {
                    setJoinCode(e.target.value)
                    setJoinError('')
                  }}
                />
                {joinError && <span className="field-error" role="alert">{joinError}</span>}
              </label>
              <div className="v2-actions-row justify-end mt-4">
                <button
                  type="button"
                  className="onb-btn onb-btn--ghost"
                  disabled={joining}
                  onClick={() => setJoinOpen(false)}
                >
                  Hủy
                </button>
                <button type="submit" className="onb-btn" disabled={joining}>
                  {joining ? 'Đang kiểm tra…' : 'Tham gia ngay'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </OnboardingShell>
  )
}
