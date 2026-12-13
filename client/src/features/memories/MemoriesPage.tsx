import { useEffect, useMemo, useState } from 'react'
import AppHeader from '../../components/AppHeader'
import type { AuthUser } from '../../lib/api'
import type { MemorialEvent, Navigate } from '../../types/app'

export interface MemoryMediaItem {
  id: string
  kind: 'image' | 'video'
  url: string
  name: string
}

export interface MemoryEntry {
  id: string
  occasionKey: string
  occasionTitle: string
  author: string
  authorId: string
  createdAt: string
  title: string
  content: string
  media: MemoryMediaItem[]
  likes?: number
  liked?: boolean
}

const STORAGE_KEY = 'huong-hoa:memories:v1'
const PAGE_SIZE = 4

function makeMemoryIllustration(title: string, bg: string, accent: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360"><rect width="640" height="360" fill="${bg}"/><rect x="18" y="18" width="604" height="324" rx="14" fill="none" stroke="${accent}" stroke-width="2" opacity="0.55"/><circle cx="320" cy="145" r="54" fill="${accent}" opacity="0.18"/><text x="320" y="158" text-anchor="middle" font-family="Georgia,serif" font-size="38" fill="${accent}">❀</text><text x="320" y="236" text-anchor="middle" font-family="Georgia,serif" font-size="22" font-weight="bold" fill="${accent}">${title}</text></svg>`
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
}

const SEED_MEMORIES: MemoryEntry[] = [
  {
    id: 'seed-mem-1',
    occasionKey: 'Giỗ Đoàn Văn An',
    occasionTitle: 'Giỗ Đoàn Văn An',
    author: 'Đoàn Minh Khang',
    authorId: 'seed-khang',
    createdAt: '2026-07-12',
    title: 'Mâm cơm giỗ Cụ Tổ và câu chuyện chiếc bình trà xưa',
    content: 'Mỗi năm tới ngày 30 tháng 6 âm lịch, cả nhà lại quây quần bên bàn thờ Cụ Tổ. Chú Tư kể lại ngày xưa Cụ tự tay trồng hàng cau trước sân và dặn con cháu dù đi xa vẫn nhớ ngày giỗ sum họp.',
    media: [
      { id: 'seed-media-1', kind: 'image', url: makeMemoryIllustration('Ký ức Giỗ Cụ Tổ', '#4a3519', '#f7dfb0'), name: 'gio-cu-to.svg' },
    ],
  },
  {
    id: 'seed-mem-2',
    occasionKey: 'Giỗ Nguyễn Thị Sen',
    occasionTitle: 'Giỗ Nguyễn Thị Sen',
    author: 'Đoàn Thị Ba',
    authorId: 'seed-ba',
    createdAt: '2026-09-25',
    title: 'Nồi chè trôi nước dâng Bà Cố',
    content: 'Sáng sớm mấy chị em đã dậy vo nếp, giã gừng làm chè trôi nước đúng vị Bà Cố thích lúc sinh thời. Mùi lá dứa thơm khắp gian bếp khiến ai cũng nhớ nụ cười hiền của Bà.',
    media: [
      { id: 'seed-media-2', kind: 'image', url: makeMemoryIllustration('Chè Trôi Nước Dâng Bà', '#3b512a', '#f8ead0'), name: 'che-troi-nuoc.svg' },
    ],
  },
  {
    id: 'seed-mem-3',
    occasionKey: 'Giỗ Đoàn Văn Hải',
    occasionTitle: 'Giỗ Đoàn Văn Hải',
    author: 'Đoàn Tấn Phong',
    authorId: 'seed-phong',
    createdAt: '2026-12-08',
    title: 'Cuốn sổ tay gia phả viết tay của Ông Hai',
    content: 'Con vừa scan lại những trang sổ tay ông Hai ghi chép tên tuổi, ngày giỗ các cụ đời trước. Nhờ có cuốn sổ này mà hôm nay cả nhà mình mới dựng lại được cây gia phả 5 đời đầy đủ.',
    media: [
      { id: 'seed-media-3', kind: 'image', url: makeMemoryIllustration('Sổ Tay Gia Phả', '#5d1810', '#f6d687'), name: 'so-tay-gia-pha.svg' },
    ],
  },
  {
    id: 'seed-mem-4',
    occasionKey: 'Giỗ Đoàn Văn An',
    occasionTitle: 'Giỗ Đoàn Văn An',
    author: 'Đoàn Thu Hương',
    authorId: 'seed-huong',
    createdAt: '2026-07-13',
    title: 'Buổi tối Tiên thường đầy đủ 5 thế hệ',
    content: 'Năm nay có thêm bé Gia Huy và bé Bảo Ngọc đời thứ 5 về thắp hương cùng ông bà. Không khí ấm cúng, các em nhỏ lần đầu được nghe kể về nguồn cội họ Đoàn.',
    media: [],
  },
  {
    id: 'seed-mem-5',
    occasionKey: 'Giỗ Nguyễn Thị Sen',
    occasionTitle: 'Giỗ Nguyễn Thị Sen',
    author: 'Lê Thị Mai',
    authorId: 'seed-mai',
    createdAt: '2026-09-24',
    title: 'Bình hoa huệ trắng sáng rằm tháng Tám',
    content: 'Bà Cố lúc nào cũng thích cắm hoa huệ trắng và bày mâm ngũ quả gọn gàng. Con cháu đời sau cứ giữ đúng nếp ấy để gian thờ luôn thanh tịnh.',
    media: [],
  },
  {
    id: 'seed-mem-6',
    occasionKey: 'Giỗ Đoàn Văn Hải',
    occasionTitle: 'Giỗ Đoàn Văn Hải',
    author: 'Đoàn Gia Bảo',
    authorId: 'seed-bao',
    createdAt: '2026-12-09',
    title: 'Tách cà phê sữa đá sáng ngày giỗ',
    content: 'Sinh thời anh Hai hay ngồi ngoài hiên uống cà phê sữa đá, đọc báo và hỏi thăm chuyện học hành của tụi nhỏ. Hôm nay anh em ngồi lại kể chuyện cũ mà thấy như anh vẫn còn đây.',
    media: [],
  },
]

function loadMemories(): MemoryEntry[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return SEED_MEMORIES
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : SEED_MEMORIES
  } catch {
    return SEED_MEMORIES
  }
}

function saveMemories(entries: MemoryEntry[]) {
  try {
    const serializable = entries.map((entry) => ({
      ...entry,
      media: entry.media.filter((item) => !item.url.startsWith('blob:')),
    }))
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(serializable))
  } catch {
    // Ignore storage quota errors when large local media is attached
  }
}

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
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  return match ? `${match[3]}/${match[2]}/${match[1]}` : isoDate
}

export default function MemoriesPage({ user, occasions, onNavigate, onLogout }: MemoriesPageProps) {
  const [memories, setMemories] = useState<MemoryEntry[]>(loadMemories)
  const [selectedOccasion, setSelectedOccasion] = useState<string>('all')
  const [page, setPage] = useState(1)
  const [composerOpen, setComposerOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [postOccasion, setPostOccasion] = useState('')
  const [pendingMedia, setPendingMedia] = useState<MemoryMediaItem[]>([])
  const [formError, setFormError] = useState('')

  useEffect(() => {
    document.documentElement.classList.add('home-is-open')
    window.scrollTo(0, 0)
    return () => {
      document.documentElement.classList.remove('home-is-open')
    }
  }, [])

  useEffect(() => {
    saveMemories(memories)
  }, [memories])

  const occasionOptions = useMemo(() => {
    const seen = new Set<string>()
    const list: Array<{ key: string; label: string }> = []
    for (const item of occasions) {
      const key = item.title
      if (seen.has(key)) continue
      seen.add(key)
      const d = new Date(`${item.date}T00:00:00`)
      list.push({ key, label: `${item.title} (${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()})` })
    }
    for (const mem of memories) {
      if (!seen.has(mem.occasionKey)) {
        seen.add(mem.occasionKey)
        list.push({ key: mem.occasionKey, label: mem.occasionTitle })
      }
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

  const handleFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return
    const added: MemoryMediaItem[] = []
    for (const file of Array.from(files)) {
      const isVideo = file.type.startsWith('video/')
      const isImage = file.type.startsWith('image/')
      if (!isVideo && !isImage) continue
      if (isVideo) {
        added.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          kind: 'video',
          url: URL.createObjectURL(file),
          name: file.name,
        })
      } else {
        const dataUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader()
          reader.onload = () => resolve(String(reader.result || ''))
          reader.onerror = () => resolve(URL.createObjectURL(file))
          reader.readAsDataURL(file)
        })
        added.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          kind: 'image',
          url: dataUrl,
          name: file.name,
        })
      }
    }
    setPendingMedia((prev) => [...prev, ...added])
  }

  const openCreateModal = () => {
    setEditingId(null)
    setTitle('')
    setContent('')
    setPostOccasion(selectedOccasion !== 'all' ? selectedOccasion : (occasionOptions[0]?.key ?? ''))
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

  const handleSaveMemory = (event: React.FormEvent) => {
    event.preventDefault()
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
    if (editingId) {
      setMemories((prev) =>
        prev.map((item) =>
          item.id === editingId
            ? { ...item, occasionKey: chosenKey, occasionTitle: chosenKey, title: cleanTitle, content: cleanContent, media: pendingMedia }
            : item,
        ),
      )
    } else {
      const entry: MemoryEntry = {
        id: `mem-${Date.now()}`,
        occasionKey: chosenKey,
        occasionTitle: chosenKey,
        author: user.full_name?.trim() || user.email || 'Thành viên',
        authorId: user.id,
        createdAt: new Date().toISOString().slice(0, 10),
        title: cleanTitle,
        content: cleanContent,
        media: pendingMedia,
      }
      setMemories((prev) => [entry, ...prev])
      setSelectedOccasion(chosenKey)
      setPage(1)
    }
    setEditingId(null)
    setTitle('')
    setContent('')
    setPendingMedia([])
    setFormError('')
    setComposerOpen(false)
  }

  const handleDeleteMemory = (entry: MemoryEntry) => {
    if (!window.confirm(`Xóa ký ức "${entry.title}"?`)) return
    setMemories((prev) => prev.filter((item) => item.id !== entry.id))
  }

  const toggleLike = (id: string) => {
    setMemories((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item
        const nextLiked = !item.liked
        const baseLikes = item.likes ?? 2
        return { ...item, liked: nextLiked, likes: nextLiked ? baseLikes + 1 : Math.max(0, baseLikes - 1) }
      }),
    )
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

            {composerOpen && (
              <div
                className="memories-modal-backdrop"
                role="dialog"
                aria-modal="true"
                aria-labelledby="memories-modal-title"
                onKeyDown={(event) => { if (event.key === 'Escape') setComposerOpen(false) }}
                onMouseDown={(event) => event.target === event.currentTarget && setComposerOpen(false)}
              >
                <form className="memories-composer memories-modal" noValidate onSubmit={handleSaveMemory}>
                  <h2 id="memories-modal-title">{editingId ? 'Chỉnh sửa ký ức' : 'Gửi nhật ký, ảnh hoặc video kỷ niệm'}</h2>
                  <div className="memories-composer__grid">
                    <label>
                      Tiêu đề ký ức
                      <input
                        autoFocus
                        value={title}
                        onChange={(event) => { setFormError(''); setTitle(event.target.value) }}
                        placeholder="Ví dụ: Bữa cơm giỗ năm nay cùng các cháu"
                        maxLength={140}
                      />
                    </label>
                    <label>
                      Thuộc dịp giỗ
                      <select value={postOccasion} onChange={(event) => setPostOccasion(event.target.value)}>
                        {occasionOptions.map((opt) => (
                          <option key={opt.key} value={opt.key}>{opt.label}</option>
                        ))}
                      </select>
                    </label>
                    <label className="memories-composer__full">
                      Nội dung nhật ký
                      <textarea
                        rows={4}
                        value={content}
                        onChange={(event) => { setFormError(''); setContent(event.target.value) }}
                        placeholder="Ghi lại lời kể, kỷ niệm, cảm xúc của bạn trong dịp giỗ..."
                        maxLength={2000}
                      />
                    </label>
                    <div className="memories-composer__full memories-upload-row">
                      <label className="memories-upload-btn">
                        + Thêm ảnh / video
                        <input
                          type="file"
                          accept="image/*,video/*"
                          multiple
                          onChange={(event) => void handleFilesSelected(event.target.files)}
                        />
                      </label>
                      <span className="memories-upload-hint">Hỗ trợ nhiều ảnh và video lưu tạm trên trình duyệt</span>
                    </div>
                    {pendingMedia.length > 0 && (
                      <div className="memories-composer__full memories-preview-grid">
                        {pendingMedia.map((item) => (
                          <div className="memories-preview-item" key={item.id}>
                            {item.kind === 'image' ? (
                              <img src={item.url} alt={item.name} />
                            ) : (
                              <video src={item.url} controls />
                            )}
                            <button
                              type="button"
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
                    <button type="button" onClick={() => setComposerOpen(false)}>Hủy</button>
                    <button type="submit" className="is-primary">{editingId ? 'Lưu thay đổi' : 'Đăng ký ức'}</button>
                  </div>
                </form>
              </div>
            )}

            <div className="memories-layout">
              <div className="memories-main-col">
                {pagedMemories.length === 0 ? (
                  <p className="memories-empty">Chưa có ký ức nào cho dịp giỗ này. Hãy là người đầu tiên chia sẻ!</p>
                ) : (
                  <div className="memories-grid">
                    {pagedMemories.map((entry) => (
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
                                <img key={item.id} src={item.url} alt={item.name} />
                              ) : (
                                <video key={item.id} src={item.url} controls />
                              ),
                            )}
                          </div>
                        )}
                        <footer className="memory-card__footer">
                          <button
                            type="button"
                            className={`memory-like-btn${entry.liked ? ' is-liked' : ''}`}
                            onClick={() => toggleLike(entry.id)}
                          >
                            {entry.liked ? '♥' : '♡'} Trân trọng ({entry.likes ?? 2})
                          </button>
                          {(user.role === 'Admin' || entry.authorId === user.id) && (
                            <div className="memory-card__actions">
                              <button type="button" className="memory-edit-btn" onClick={() => openEditModal(entry)}>Sửa</button>
                              <button type="button" className="memory-delete-btn" onClick={() => handleDeleteMemory(entry)}>Xóa</button>
                            </div>
                          )}
                        </footer>
                      </article>
                    ))}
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
                          {opt.key} ({count})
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
