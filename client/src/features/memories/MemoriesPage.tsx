import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import AppHeader from '../../components/AppHeader'
import { memoriesApi } from '../../lib/api'
import type { AuthUser } from '../../lib/api'
import type { MemorialEvent, MemoryEntry, MemoryMediaItem, Navigate } from '../../types/app'

export type { MemoryEntry, MemoryMediaItem }

const PAGE_SIZE = 4
const MAX_IMAGE_BYTES = 5 * 1024 * 1024
const MAX_VIDEO_BYTES = 25 * 1024 * 1024
const MAX_MEDIA_ITEMS = 20
const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
const ALLOWED_VIDEO_TYPES = new Set(['video/mp4', 'video/webm', 'video/quicktime'])

interface MemoriesPageProps {
  user: AuthUser
  occasions: MemorialEvent[]
  onNavigate: Navigate
  onLogout: () => void
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'HH'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

function formatViDate(isoDate: string): string {
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})/)
  return match ? `${match[3]}/${match[2]}/${match[1]}` : isoDate
}

export default function MemoriesPage({ user, occasions, onNavigate, onLogout }: MemoriesPageProps) {
  const [memories, setMemories] = useState<MemoryEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [actionError, setActionError] = useState('')
  const [selectedOccasion, setSelectedOccasion] = useState<string>('all')
  const [page, setPage] = useState(1)
  const [composerOpen, setComposerOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [postOccasion, setPostOccasion] = useState('')
  const [pendingMedia, setPendingMedia] = useState<MemoryMediaItem[]>([])
  const [uploadingCount, setUploadingCount] = useState(0)
  const [saving, setSaving] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [likingIds, setLikingIds] = useState<string[]>([])
  const [formError, setFormError] = useState('')
  const refreshedMediaPaths = useRef<Set<string>>(new Set())

  useEffect(() => {
    document.documentElement.classList.add('home-is-open')
    window.scrollTo(0, 0)
    return () => {
      document.documentElement.classList.remove('home-is-open')
    }
  }, [])

  const fetchMemories = useCallback(async () => {
    setLoading(true)
    setLoadError('')
    try {
      const response = await memoriesApi.list()
      setMemories(response.memories)
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Chưa tải được sổ ký ức gia đình.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    refreshedMediaPaths.current.clear()
    void fetchMemories()
  }, [fetchMemories, user.family_owner_id])

  const refreshMediaSignedUrl = useCallback(async (mediaItem: MemoryMediaItem) => {
    const path = mediaItem.path
    if (!path || refreshedMediaPaths.current.has(path)) return
    refreshedMediaPaths.current.add(path)
    try {
      const { url } = await memoriesApi.getSignedMediaUrl(path)
      setMemories((prev) =>
        prev.map((entry) => ({
          ...entry,
          media: entry.media.map((m) => (m.path === path ? { ...m, url } : m)),
        })),
      )
      setPendingMedia((prev) =>
        prev.map((m) => (m.path === path ? { ...m, url } : m)),
      )
    } catch {
      // Keep current element fallback if signed URL cannot be refreshed.
    }
  }, [])

  const occasionOptions = useMemo(() => {
    const seen = new Set<string>()
    const list: Array<{ key: string; title: string; label: string }> = []
    for (const item of occasions) {
      const key = item.title
      if (seen.has(key)) continue
      seen.add(key)
      const d = new Date(`${item.date}T00:00:00`)
      list.push({
        key,
        title: item.title,
        label: `${item.title} (${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()})`,
      })
    }
    for (const mem of memories) {
      if (!seen.has(mem.occasionKey)) {
        seen.add(mem.occasionKey)
        const displayTitle =
          mem.occasionKey === 'chung' || !mem.occasionTitle || mem.occasionTitle === 'chung'
            ? 'Ký ức gia đình'
            : mem.occasionTitle
        list.push({
          key: mem.occasionKey,
          title: displayTitle,
          label: displayTitle,
        })
      }
    }
    if (list.length === 0) {
      list.push({
        key: 'Ký ức gia đình',
        title: 'Ký ức gia đình',
        label: 'Ký ức gia đình',
      })
    }
    return list
  }, [occasions, memories])

  useEffect(() => {
    if (!postOccasion && occasionOptions.length > 0) {
      setPostOccasion(occasionOptions[0].key)
    }
  }, [occasionOptions, postOccasion])

  const filteredMemories = useMemo(() => {
    if (selectedOccasion === 'all') return memories
    return memories.filter((item) => item.occasionKey === selectedOccasion)
  }, [memories, selectedOccasion])

  const totalPages = Math.max(1, Math.ceil(filteredMemories.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pagedMemories = filteredMemories.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return
    const files = Array.from(fileList)
    const errors: string[] = []
    const validFiles: File[] = []

    for (const file of files) {
      const isImage = ALLOWED_IMAGE_TYPES.has(file.type)
      const isVideo = ALLOWED_VIDEO_TYPES.has(file.type)
      if (!isImage && !isVideo) {
        errors.push(`"${file.name}": chỉ hỗ trợ ảnh JPG, PNG, WEBP, GIF (≤5MB) hoặc video MP4, WEBM, MOV (≤25MB).`)
        continue
      }
      if (isImage && file.size > MAX_IMAGE_BYTES) {
        errors.push(`Ảnh "${file.name}" vượt quá giới hạn 5MB.`)
        continue
      }
      if (isVideo && file.size > MAX_VIDEO_BYTES) {
        errors.push(`Video "${file.name}" vượt quá giới hạn 25MB.`)
        continue
      }
      if (pendingMedia.length + validFiles.length >= MAX_MEDIA_ITEMS) {
        errors.push(`Mỗi ký ức tối đa ${MAX_MEDIA_ITEMS} tệp ảnh hoặc video.`)
        break
      }
      validFiles.push(file)
    }

    if (errors.length > 0) {
      setFormError(errors[0])
    } else {
      setFormError('')
    }

    if (validFiles.length === 0) return

    setUploadingCount((count) => count + validFiles.length)
    for (const file of validFiles) {
      try {
        const uploaded = await memoriesApi.uploadMedia(file)
        setPendingMedia((prev) => [...prev, uploaded])
      } catch (error) {
        setFormError(
          error instanceof Error
            ? `Tải "${file.name}" thất bại: ${error.message}`
            : `Không tải lên được tệp "${file.name}".`,
        )
      } finally {
        setUploadingCount((count) => Math.max(0, count - 1))
      }
    }
  }

  const openCreateModal = () => {
    setEditingId(null)
    setTitle('')
    setContent('')
    setPostOccasion(selectedOccasion !== 'all' ? selectedOccasion : (occasionOptions[0]?.key ?? 'Ký ức gia đình'))
    setPendingMedia([])
    setFormError('')
    setComposerOpen(true)
  }

  const openEditModal = (entry: MemoryEntry) => {
    setEditingId(entry.id)
    setTitle(entry.title)
    setContent(entry.content)
    setPostOccasion(entry.occasionKey)
    setPendingMedia(entry.media)
    setFormError('')
    setComposerOpen(true)
  }

  const closeComposer = () => {
    if (saving || uploadingCount > 0) return
    setComposerOpen(false)
  }

  const handleSaveMemory = async (event: React.FormEvent) => {
    event.preventDefault()
    if (saving || uploadingCount > 0) return
    const cleanTitle = title.trim()
    const cleanContent = content.trim()
    if (!cleanTitle) {
      setFormError('Vui lòng nhập tiêu đề ký ức.')
      return
    }
    if (!cleanContent) {
      setFormError('Vui lòng nhập nội dung nhật ký.')
      return
    }
    const chosenKey = postOccasion || occasionOptions[0]?.key || 'Ký ức gia đình'
    const chosenTitle = occasionOptions.find((opt) => opt.key === chosenKey)?.title ?? chosenKey

    setSaving(true)
    setFormError('')
    try {
      if (editingId) {
        const updated = await memoriesApi.update(editingId, {
          occasionKey: chosenKey,
          occasionTitle: chosenTitle,
          title: cleanTitle,
          content: cleanContent,
          media: pendingMedia,
        })
        setMemories((prev) => prev.map((item) => (item.id === editingId ? updated : item)))
      } else {
        const created = await memoriesApi.create({
          occasionKey: chosenKey,
          occasionTitle: chosenTitle,
          title: cleanTitle,
          content: cleanContent,
          media: pendingMedia,
        })
        setMemories((prev) => [created, ...prev])
        setSelectedOccasion(created.occasionKey)
        setPage(1)
      }
      setEditingId(null)
      setTitle('')
      setContent('')
      setPendingMedia([])
      setComposerOpen(false)
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Chưa lưu được ký ức. Vui lòng thử lại.')
    } finally {
      setSaving(false)
    }
  }

  const handleDeleteMemory = async (entry: MemoryEntry) => {
    if (deletingId === entry.id) return
    if (!window.confirm(`Xóa ký ức "${entry.title}"?`)) return
    setActionError('')
    setDeletingId(entry.id)
    try {
      await memoriesApi.remove(entry.id)
      setMemories((prev) => prev.filter((item) => item.id !== entry.id))
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Chưa xóa được ký ức.')
    } finally {
      setDeletingId((current) => (current === entry.id ? null : current))
    }
  }

  const toggleLike = async (id: string) => {
    if (likingIds.includes(id)) return
    setActionError('')
    setLikingIds((prev) => [...prev, id])
    try {
      const result = await memoriesApi.toggleLike(id)
      setMemories((prev) =>
        prev.map((item) =>
          item.id === id ? { ...item, liked: result.liked, likes: result.likes } : item,
        ),
      )
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Chưa cập nhật được lượt trân trọng.')
    } finally {
      setLikingIds((prev) => prev.filter((itemId) => itemId !== id))
    }
  }

  const totalMediaCount = useMemo(() => memories.reduce((sum, item) => sum + item.media.length, 0), [memories])

  return (
    <div className="memories-page">
      <div className="memories-stage">
        <div className="memories-canvas">
          <AppHeader user={user} active="memories" occasions={occasions} onNavigate={onNavigate} onLogout={onLogout} />
          <main className="memories-content">
            <div className="memories-header-row">
              <div>
                <p className="memories-eyebrow">NHẬT KÝ &amp; KỶ NIỆM GIA ĐÌNH</p>
                <h1>Ký ức</h1>
              </div>
              <div className="memories-controls">
                <label>
                  <span>Dịp giỗ</span>
                  <select
                    aria-label="Chọn ngày giỗ để xem ký ức"
                    value={selectedOccasion}
                    onChange={(event) => {
                      setSelectedOccasion(event.target.value)
                      setPage(1)
                    }}
                  >
                    <option value="all">Tất cả dịp giỗ ({memories.length})</option>
                    {occasionOptions.map((opt) => (
                      <option key={opt.key} value={opt.key}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  className="memories-add-btn"
                  onClick={openCreateModal}
                >
                  + Gửi ký ức mới
                </button>
              </div>
            </div>

            {actionError && (
              <div className="memories-alert" role="alert">
                <span>{actionError}</span>
                <button type="button" aria-label="Đóng thông báo lỗi" onClick={() => setActionError('')}>×</button>
              </div>
            )}

            {composerOpen && (
              <div
                className="memories-modal-backdrop"
                role="dialog"
                aria-modal="true"
                aria-labelledby="memories-modal-title"
                onKeyDown={(event) => { if (event.key === 'Escape') closeComposer() }}
                onMouseDown={(event) => event.target === event.currentTarget && closeComposer()}
              >
                <form className="memories-composer memories-modal" noValidate onSubmit={(event) => void handleSaveMemory(event)}>
                  <h2 id="memories-modal-title">{editingId ? 'Chỉnh sửa ký ức' : 'Gửi nhật ký, ảnh hoặc video kỷ niệm'}</h2>
                  <div className="memories-composer__grid">
                    <label>
                      Tiêu đề ký ức
                      <input
                        autoFocus
                        disabled={saving}
                        value={title}
                        onChange={(event) => { setFormError(''); setTitle(event.target.value) }}
                        placeholder="Ví dụ: Bữa cơm giỗ năm nay cùng các cháu"
                        maxLength={140}
                      />
                    </label>
                    <label>
                      Thuộc dịp giỗ
                      <select disabled={saving} value={postOccasion} onChange={(event) => setPostOccasion(event.target.value)}>
                        {occasionOptions.map((opt) => (
                          <option key={opt.key} value={opt.key}>{opt.label}</option>
                        ))}
                      </select>
                    </label>
                    <label className="memories-composer__full">
                      Nội dung nhật ký
                      <textarea
                        rows={4}
                        disabled={saving}
                        value={content}
                        onChange={(event) => { setFormError(''); setContent(event.target.value) }}
                        placeholder="Ghi lại lời kể, kỷ niệm, cảm xúc của bạn trong dịp giỗ..."
                        maxLength={2000}
                      />
                    </label>
                    <div className="memories-composer__full memories-upload-row">
                      <label className={`memories-upload-btn${uploadingCount > 0 ? ' is-uploading' : ''}`}>
                        {uploadingCount > 0 ? `Đang tải ${uploadingCount} tệp lên…` : '+ Thêm ảnh / video'}
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime"
                          multiple
                          disabled={saving}
                          onChange={(event) => {
                            const files = event.target.files
                            void handleFilesSelected(files)
                            event.target.value = ''
                          }}
                        />
                      </label>
                      <span className="memories-upload-hint">
                        Hỗ trợ ảnh JPG, PNG, WEBP, GIF (≤5MB) và video MP4, WEBM, MOV (≤25MB)
                      </span>
                    </div>
                    {pendingMedia.length > 0 && (
                      <div className="memories-composer__full memories-preview-grid">
                        {pendingMedia.map((item) => (
                          <div className="memories-preview-item" key={item.id}>
                            {item.kind === 'image' ? (
                              <img src={item.url} alt={item.name} onError={() => void refreshMediaSignedUrl(item)} />
                            ) : (
                              <video src={item.url} controls onError={() => void refreshMediaSignedUrl(item)} />
                            )}
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => setPendingMedia((prev) => prev.filter((m) => m.id !== item.id))}
                              aria-label={`Xóa ${item.name}`}
                            >
                              ×
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  {formError && <p className="memories-composer__error" role="alert">{formError}</p>}
                  <div className="memories-composer__actions">
                    <button type="button" disabled={saving || uploadingCount > 0} onClick={closeComposer}>Hủy</button>
                    <button type="submit" className="is-primary" disabled={saving || uploadingCount > 0}>
                      {saving ? 'Đang lưu…' : uploadingCount > 0 ? 'Đang tải tệp…' : editingId ? 'Lưu thay đổi' : 'Đăng ký ức'}
                    </button>
                  </div>
                </form>
              </div>
            )}

            <div className="memories-layout">
              <div className="memories-main-col">
                {loading && memories.length === 0 ? (
                  <p className="memories-empty" role="status">Đang tải sổ ký ức gia đình…</p>
                ) : loadError && memories.length === 0 ? (
                  <div className="memories-empty" role="alert">
                    <p>{loadError}</p>
                    <button type="button" className="memories-retry-btn" onClick={() => void fetchMemories()}>
                      Thử lại
                    </button>
                  </div>
                ) : pagedMemories.length === 0 ? (
                  <p className="memories-empty">Chưa có ký ức nào cho dịp giỗ này. Hãy là người đầu tiên chia sẻ!</p>
                ) : (
                  <div className="memories-grid">
                    {pagedMemories.map((entry) => {
                      const canManage = user.role === 'Admin' || entry.authorId === user.id
                      const isDeleting = deletingId === entry.id
                      const isLiking = likingIds.includes(entry.id)
                      return (
                        <article className="memory-card" key={entry.id}>
                          <header className="memory-card__head">
                            <div className="memory-card__author">
                              <span className="memory-card__avatar" aria-hidden="true">{getInitials(entry.author)}</span>
                              <div>
                                <strong>{entry.author}</strong>
                                <time dateTime={entry.createdAt}>{formatViDate(entry.createdAt)}</time>
                              </div>
                            </div>
                            <span className="memory-card__badge">{entry.occasionTitle}</span>
                          </header>
                          <h3>{entry.title}</h3>
                          <p className="memory-card__content">{entry.content}</p>
                          {entry.media.length > 0 && (
                            <div className="memory-card__media">
                              {entry.media.map((item) =>
                                item.kind === 'image' ? (
                                  <img
                                    key={item.id}
                                    src={item.url}
                                    alt={item.name}
                                    onError={() => void refreshMediaSignedUrl(item)}
                                  />
                                ) : (
                                  <video
                                    key={item.id}
                                    src={item.url}
                                    controls
                                    onError={() => void refreshMediaSignedUrl(item)}
                                  />
                                ),
                              )}
                            </div>
                          )}
                          <footer className="memory-card__footer">
                            <button
                              type="button"
                              disabled={isLiking}
                              className={`memory-like-btn${entry.liked ? ' is-liked' : ''}`}
                              onClick={() => void toggleLike(entry.id)}
                            >
                              {entry.liked ? '♥' : '♡'} Trân trọng ({entry.likes})
                            </button>
                            {canManage && (
                              <div className="memory-card__actions">
                                <button type="button" disabled={isDeleting} className="memory-edit-btn" onClick={() => openEditModal(entry)}>Sửa</button>
                                <button type="button" disabled={isDeleting} className="memory-delete-btn" onClick={() => void handleDeleteMemory(entry)}>
                                  {isDeleting ? 'Đang xóa…' : 'Xóa'}
                                </button>
                              </div>
                            )}
                          </footer>
                        </article>
                      )
                    })}
                  </div>
                )}

                {totalPages > 1 && (
                  <nav className="memories-pagination" aria-label="Phân trang ký ức">
                    <button type="button" disabled={safePage <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                      ‹ Trước
                    </button>
                    <div className="memories-pagination__pages">
                      {Array.from({ length: totalPages }, (_, index) => index + 1).map((pageNum) => (
                        <button
                          key={pageNum}
                          type="button"
                          className={pageNum === safePage ? 'is-active' : ''}
                          aria-current={pageNum === safePage ? 'page' : undefined}
                          onClick={() => setPage(pageNum)}
                        >
                          {pageNum}
                        </button>
                      ))}
                    </div>
                    <button type="button" disabled={safePage >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>
                      Sau ›
                    </button>
                  </nav>
                )}
              </div>

              <aside className="memories-sidebar" aria-label="Tổng quan sổ ký ức">
                <div className="memories-side-card">
                  <h2>Sổ lưu niệm gia đình</h2>
                  <p className="memories-side-desc">Nơi con cháu gửi gắm lời kể, hình ảnh và thước phim mỗi dịp giỗ chạp sum vầy.</p>
                  <div className="memories-stats">
                    <div><strong>{memories.length}</strong><span>Bài viết</span></div>
                    <div><strong>{totalMediaCount}</strong><span>Ảnh &amp; Video</span></div>
                    <div><strong>{occasionOptions.length}</strong><span>Dịp giỗ</span></div>
                  </div>
                </div>
                <div className="memories-side-card">
                  <h3>Lọc nhanh theo dịp giỗ</h3>
                  <div className="memories-pill-list">
                    <button
                      type="button"
                      className={selectedOccasion === 'all' ? 'is-active' : ''}
                      onClick={() => { setSelectedOccasion('all'); setPage(1) }}
                    >
                      Tất cả ({memories.length})
                    </button>
                    {occasionOptions.map((opt) => {
                      const count = memories.filter((m) => m.occasionKey === opt.key).length
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          className={selectedOccasion === opt.key ? 'is-active' : ''}
                          onClick={() => { setSelectedOccasion(opt.key); setPage(1) }}
                        >
                          {opt.label} ({count})
                        </button>
                      )
                    })}
                  </div>
                </div>
              </aside>
            </div>
          </main>
        </div>
      </div>
    </div>
  )
}
