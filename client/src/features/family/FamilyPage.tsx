import { useEffect, useMemo, useRef, useState } from 'react'
import AppHeader from '../../components/AppHeader'
import type { AuthUser } from '../../lib/api'
import { buildGraveSearchUrl, uploadPortrait, validateMemberDates } from '../../data/familyStore'
import type { FamilyMemberDraft, FamilyMemberRecord } from '../../data/familyStore'
import avatarIcon from '../../assets/images/home/icons/avatar-default.svg'
import treeFrameImage from '../../assets/images/family/tree-frame.webp'
import scrollKnotImage from '../../assets/images/family/scroll-knot.webp'
import preserveTraditionCalligraphy from '../../assets/images/family/calligraphy-preserve-tradition.png'
import rememberRootsCalligraphy from '../../assets/images/family/calligraphy-remember-roots.png'
import scrollRollerImage from '../../assets/images/family/scroll-roller.webp'
import phoenixDividerImage from '../../assets/images/family/phoenix-divider.png'
import type { Navigate } from '../../types/app'
import DigitalTabletPanel from './DigitalTabletPanel'
import { formatSouthernRankLabel, getKinshipTitle, normalizeText } from './kinship'

interface FamilyPageProps {
  members: FamilyMemberRecord[]
  error: string
  user: AuthUser
  onSaveMember: (member: FamilyMemberDraft) => Promise<string>
  onToggleHidden: (memberId: string, hidden: boolean) => Promise<void>
  onNavigate: Navigate
  onLogout: () => void
}

const HONORIFIC_SUGGESTIONS = ['Ông Cố', 'Bà Cố', 'Ông Nội', 'Bà Nội', 'Ông Hai', 'Bà Hai', 'Bác', 'Chú', 'Cô', 'Cậu', 'Dì']

export default function FamilyPage({
  members,
  error,
  user,
  onSaveMember,
  onToggleHidden,
  onNavigate,
  onLogout,
}: FamilyPageProps) {
  const isAdmin = user.role === 'Admin'
  const familyName = 'Đoàn'
  const familyTitle = `Gia phả nhà họ ${familyName}`.toLocaleUpperCase('vi')
  const familyTitleSize = Math.max(18, Math.min(30, 920 / familyTitle.length))
  const [tab, setTab] = useState<'tree' | 'members' | 'tablet'>('tree')
  const [query, setQuery] = useState('')
  const [generation, setGeneration] = useState('all')
  const [showHidden, setShowHidden] = useState(false)
  const [treeOpen, setTreeOpen] = useState(false)
  const treeTimer = useRef(0)
  const [selectedId, setSelectedId] = useState('')
  const [draft, setDraft] = useState<FamilyMemberDraft | null>(null)
  const [foodText, setFoodText] = useState('')
  const [formError, setFormError] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<keyof FamilyMemberDraft, string>>>({})
  const fieldRefs = useRef<Partial<Record<keyof FamilyMemberDraft, HTMLElement | null>>>({})
  const [saving, setSaving] = useState(false)
  const [uploadingPortrait, setUploadingPortrait] = useState(false)
  const [locatingGps, setLocatingGps] = useState(false)
  const [togglingHidden, setTogglingHidden] = useState(false)
  const [focusId, setFocusId] = useState('')
  const [titleFilter, setTitleFilter] = useState('all')

  const treeMembers = members.filter((member) => !member.is_hidden)
  const visibleMembers = members.filter(
    (member) =>
      (showHidden && isAdmin ? true : !member.is_hidden) &&
      (generation === 'all' || member.generation === Number(generation)) &&
      member.name.toLocaleLowerCase('vi').includes(query.trim().toLocaleLowerCase('vi')),
  )

  const focusMember = useMemo(() => {
    return (
      treeMembers.find((m) => m.id === focusId) ??
      treeMembers.find((m) => m.id === selectedId) ??
      treeMembers[0]
    )
  }, [treeMembers, focusId, selectedId])

  // Gom 3 thế hệ quanh focusMember:
  // Tầng 1: Cha, mẹ của tâm điểm
  // Tầng 2: Tâm điểm, Vợ/Chồng, Anh/Chị/Em ruột
  // Tầng 3: Con ruột của tâm điểm
  const threeGenRows = useMemo(() => {
    if (!focusMember) return []

    const parents = treeMembers.filter(
      (m) => m.id === focusMember.father_id || m.id === focusMember.mother_id,
    )

    const sameGenPeers = treeMembers.filter((m) => {
      if (m.id === focusMember.id) return true
      if (m.id === focusMember.spouse_id || m.spouse_id === focusMember.id) return true
      const shareFather = focusMember.father_id && m.father_id === focusMember.father_id
      const shareMother = focusMember.mother_id && m.mother_id === focusMember.mother_id
      return Boolean(shareFather || shareMother)
    })

    const children = treeMembers.filter(
      (m) => m.father_id === focusMember.id || m.mother_id === focusMember.id,
    )

    return [
      { key: 'upper', label: 'THẾ HỆ CHA MẸ', items: parents },
      { key: 'current', label: `THẾ HỆ ĐỜI ${focusMember.generation} (TÂM ĐIỂM)`, items: sameGenPeers },
      { key: 'lower', label: 'THẾ HỆ CON CÁI', items: children },
    ].filter((row) => row.items.length > 0)
  }, [treeMembers, focusMember])

  const isMemberMatched = (member: FamilyMemberRecord) => {
    const matchesGen = generation === 'all' || member.generation === Number(generation)
    const normalizedQuery = normalizeText(query)
    const matchesName = !normalizedQuery || normalizeText(member.name).includes(normalizedQuery)
    const kinship = focusMember ? getKinshipTitle(member, focusMember) : ''
    const matchesTitle =
      titleFilter === 'all' ||
      (titleFilter === 'parents' && (kinship === 'Cha' || kinship === 'Mẹ')) ||
      (titleFilter === 'spouse' && kinship === 'Vợ/Chồng') ||
      (titleFilter === 'siblings' && (kinship.startsWith('Anh/Chị') || kinship.startsWith('Em'))) ||
      (titleFilter === 'children' && kinship.startsWith('Con'))

    return matchesGen && matchesName && matchesTitle
  }

  const searchSuggestions = useMemo(() => {
    const normalizedQuery = normalizeText(query)
    if (!normalizedQuery) return []
    return treeMembers.filter((m) => normalizeText(m.name).includes(normalizedQuery)).slice(0, 6)
  }, [treeMembers, query])

  const handleFocusMember = (memberId: string) => {
    setFocusId(memberId)
    setSelectedId(memberId)
  }
  const selectedMember = visibleMembers.find((member) => member.id === selectedId) ?? visibleMembers[0]
  const familyGenerations = Array.from(
    { length: Math.max(0, ...treeMembers.map((member) => member.generation)) },
    (_, index) => ({
      label: `ĐỜI THỨ ${index + 1}`,
      members: treeMembers.filter((member) => member.generation === index + 1),
    }),
  ).filter((item) => item.members.length)
  const memberName = (id: string | null) => members.find((member) => member.id === id)?.name ?? 'Chưa cập nhật'

  const openEditor = (member?: FamilyMemberRecord) => {
    if (!isAdmin) return
    setFormError('')
    setFoodText(member?.favorite_foods.join(', ') ?? '')
    setDraft(
      member
        ? { ...member }
        : {
            name: '',
            role: 'Thành viên',
            generation: 1,
            birth_year: null,
            death_year: null,
            southern_rank: null,
            father_id: null,
            mother_id: null,
            spouse_id: null,
            death_lunar_year: null,
            death_lunar_leap: false,
            leap_policy: 'regular',
            eve_worship_time: '17:00',
            lunar_day: null,
            lunar_month: null,
            default_worship_time: '10:00',
            favorite_foods: [],
            honorific: null,
            portrait_url: null,
            biography: '',
            grave_location: '',
            grave_map_url: null,
          },
    )
  }

  const setField = <K extends keyof FamilyMemberDraft>(key: K, value: FamilyMemberDraft[K]) => {
    setFormError('')
    setFieldErrors((prev) => {
      if (!prev[key]) return prev
      const next = { ...prev }
      delete next[key]
      return next
    })
    setDraft((current) => current ? key === 'death_year' && value === null
      ? { ...current, death_year: null, lunar_day: null, lunar_month: null, death_lunar_year: null, death_lunar_leap: false }
      : key === 'generation' && Number(value) <= 1
        ? { ...current, generation: Number(value), father_id: null, mother_id: null }
        : { ...current, [key]: value } : null)
  }

  const handlePortraitUpload = async (file?: File) => {
    if (!file) return
    setUploadingPortrait(true)
    setFormError('')
    try {
      const url = await uploadPortrait(file)
      setField('portrait_url', url)
    } catch (cause) {
      setFormError(cause instanceof Error ? cause.message : 'Không tải lên được ảnh thờ.')
    } finally {
      setUploadingPortrait(false)
    }
  }

  const handleGetCurrentLocation = () => {
    if (!navigator.geolocation) {
      setFormError('Trình duyệt không hỗ trợ lấy tọa độ GPS.')
      return
    }
    setLocatingGps(true)
    setFormError('')
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = position.coords.latitude.toFixed(6)
        const lng = position.coords.longitude.toFixed(6)
        setField('grave_map_url', `${lat}, ${lng}`)
        setLocatingGps(false)
      },
      (geoError) => {
        const message =
          geoError.code === geoError.PERMISSION_DENIED
            ? 'Trình duyệt đang chặn quyền vị trí. Vui lòng cấp quyền hoặc dán tọa độ thủ công.'
            : geoError.code === geoError.TIMEOUT
              ? 'Quá thời gian lấy vị trí GPS. Vui lòng thử lại hoặc dán tọa độ.'
              : 'Thiết bị hiện tại không hỗ trợ định vị GPS (thường gặp trên PC). Hãy dùng "Tìm / Xem thử" để lấy tọa độ.'
        setFormError(message)
        setLocatingGps(false)
      },
      { enableHighAccuracy: true, timeout: 10000 },
    )
  }

  const validateEditorFields = (member: FamilyMemberDraft): Partial<Record<keyof FamilyMemberDraft, string>> => {
    const errors: Partial<Record<keyof FamilyMemberDraft, string>> = {}
    const currentYear = new Date().getFullYear()
    if (!member.name.trim()) errors.name = 'Vui lòng nhập họ và tên.'
    if (!member.role.trim()) errors.role = 'Vui lòng nhập vai trò.'
    if (!Number.isInteger(member.generation) || member.generation < 1 || member.generation > 20) {
      errors.generation = 'Đời thứ phải là số nguyên từ 1 đến 20.'
    }
    if (member.birth_year !== null && (!Number.isInteger(member.birth_year) || member.birth_year < 1800 || member.birth_year > currentYear)) {
      errors.birth_year = `Năm sinh phải nằm trong khoảng 1800–${currentYear}.`
    }
    if (member.death_year !== null) {
      if (!Number.isInteger(member.death_year) || member.death_year < 1800 || member.death_year > currentYear) {
        errors.death_year = `Năm mất phải nằm trong khoảng 1800–${currentYear}.`
      } else if (member.birth_year !== null && member.death_year < member.birth_year) {
        errors.death_year = 'Năm mất không được nhỏ hơn năm sinh.'
      }
      if (member.death_lunar_year != null && (!Number.isInteger(member.death_lunar_year) || member.death_lunar_year < 1800 || member.death_lunar_year > currentYear)) {
        errors.death_lunar_year = `Năm mất âm lịch phải nằm trong khoảng 1800–${currentYear}.`
      }
      if (member.lunar_day !== null && (!Number.isInteger(member.lunar_day) || member.lunar_day < 1 || member.lunar_day > 30)) {
        errors.lunar_day = 'Ngày giỗ âm phải từ 1 đến 30.'
      }
      if (member.lunar_month !== null && (!Number.isInteger(member.lunar_month) || member.lunar_month < 1 || member.lunar_month > 12)) {
        errors.lunar_month = 'Tháng giỗ âm phải từ 1 đến 12.'
      }
      if (!member.eve_worship_time?.trim()) errors.eve_worship_time = 'Vui lòng chọn giờ Tiên thường.'
      if (!member.default_worship_time?.trim()) errors.default_worship_time = 'Vui lòng chọn giờ Chính giỗ.'
    }
    return errors
  }

  const saveEditor = async () => {
    if (!draft) return
    const errors = validateEditorFields(draft)
    const firstErrorKey = (Object.keys(errors) as Array<keyof FamilyMemberDraft>)[0]
    if (firstErrorKey) {
      setFieldErrors(errors)
      setFormError('')
      const target = fieldRefs.current[firstErrorKey]
      target?.focus()
      target?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
      return
    }
    const validationError = validateMemberDates(draft)
    if (validationError) {
      setFormError(validationError)
      return
    }
    setSaving(true)
    setFormError('')
    try {
      const id = await onSaveMember({
        ...draft,
        father_id: draft.generation <= 1 ? null : draft.father_id,
        mother_id: draft.generation <= 1 ? null : draft.mother_id,
        favorite_foods: foodText
          .split(',')
          .map((food) => food.trim())
          .filter(Boolean),
      })
      setSelectedId(id)
      setDraft(null)
    } catch (cause) {
      setFormError(cause instanceof Error ? cause.message : 'Không lưu được hồ sơ.')
    } finally {
      setSaving(false)
    }
  }

  const handleToggleHidden = async (member: FamilyMemberRecord) => {
    if (!isAdmin) return
    if (!member.is_hidden && !window.confirm(`Bạn có chắc muốn ẩn hồ sơ "${member.name}" khỏi danh sách và trang Bài vị số?`)) {
      return
    }
    setTogglingHidden(true)
    try {
      await onToggleHidden(member.id, !member.is_hidden)
    } catch (cause) {
      window.alert(cause instanceof Error ? cause.message : 'Không thể cập nhật trạng thái ẩn hồ sơ.')
    } finally {
      setTogglingHidden(false)
    }
  }

  const revealTree = () => {
    window.clearTimeout(treeTimer.current)
    setTreeOpen(false)
    treeTimer.current = window.setTimeout(() => setTreeOpen(true), 240)
  }

  useEffect(() => {
    document.documentElement.classList.add('home-is-open')
    window.scrollTo(0, 0)
    return () => {
      window.clearTimeout(treeTimer.current)
      document.documentElement.classList.remove('home-is-open')
    }
  }, [])

  useEffect(() => {
    if (!draft) return undefined
    const prevHtmlOverflow = document.documentElement.style.overflow
    const prevBodyOverflow = document.body.style.overflow
    document.documentElement.style.overflow = 'hidden'
    document.body.style.overflow = 'hidden'
    return () => {
      document.documentElement.style.overflow = prevHtmlOverflow
      document.body.style.overflow = prevBodyOverflow
    }
  }, [draft])

  useEffect(() => {
    if (tab !== 'tree') {
      window.clearTimeout(treeTimer.current)
      setTreeOpen(false)
      return undefined
    }
    revealTree()
    return () => window.clearTimeout(treeTimer.current)
  }, [tab])

  return (
    <div className="family-page">
      <div className="family-stage">
        <div className="family-canvas">
          <AppHeader user={user} active="family" onNavigate={(next) => next === 'family' ? revealTree() : onNavigate(next)} onLogout={onLogout} />
          <div className="family-toolbar">
            <h1>Nhà họ {familyName}</h1><span />
            <div className="family-tabs" role="tablist">
              <button className={tab === 'tree' ? 'is-active' : ''} type="button" role="tab" aria-selected={tab === 'tree'} onClick={() => tab === 'tree' ? revealTree() : setTab('tree')}>Gia phả</button>
              <button className={tab === 'members' ? 'is-active' : ''} type="button" role="tab" aria-selected={tab === 'members'} onClick={() => setTab('members')}>Thành viên</button>
              <button className={tab === 'tablet' ? 'is-active' : ''} type="button" role="tab" aria-selected={tab === 'tablet'} onClick={() => setTab('tablet')}>Bài vị số</button>
            </div>
            {tab === 'tree' && <div className="family-toolbar__actions"><button type="button">⛶&nbsp; Vừa khung</button><button type="button" onClick={() => window.print()}>▣&nbsp; In phả đồ</button></div>}
          </div>

          <main className="family-content">
            {error && <p className="family-load-error" role="alert">{error}</p>}
            {tab === 'tree' ? (
              <section className={`family-scroll${treeOpen ? ' is-open' : ''}`} aria-label="Gia phả nhà họ Đoàn">
                <div className="family-scroll__sheet">
                  <div className="family-scroll__paper">
                    <img className="family-scroll__backdrop" src={treeFrameImage} alt="" />
                    <svg className="family-banner-copy" viewBox="0 0 760 145" role="img" aria-label={familyTitle}>
                      <defs>
                        <path id="family-title-curve" d="M 55 80 Q 380 24 705 80" />
                      </defs>
                      <text className="family-banner-copy__title" textAnchor="middle" style={{ fontSize: familyTitleSize }}><textPath href="#family-title-curve" startOffset="50%" textAnchor="middle">{familyTitle}</textPath></text>
                    </svg>
                    <img className="family-calligraphy family-calligraphy--left" src={preserveTraditionCalligraphy} alt="Giữ nếp nhà" />
                    <img className="family-calligraphy family-calligraphy--right" src={rememberRootsCalligraphy} alt="Nhớ cội nguồn" />
                    <div className="family-tree-filters">
                      <div className="family-tree-search">
                        <input
                          type="text"
                          value={query}
                          onChange={(event) => setQuery(event.target.value)}
                          placeholder="Tìm theo tên thành viên..."
                        />
                        {searchSuggestions.length > 0 && (
                          <ul className="family-search-dropdown">
                            {searchSuggestions.map((person) => (
                              <li key={person.id}>
                                <button
                                  type="button"
                                  onClick={() => {
                                    handleFocusMember(person.id)
                                    setQuery('')
                                  }}
                                >
                                  <strong>{person.name}</strong>
                                  <span>Đời {person.generation}</span>
                                </button>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>

                      <select
                        value={titleFilter}
                        onChange={(event) => setTitleFilter(event.target.value)}
                        aria-label="Lọc theo tôn xưng"
                      >
                        <option value="all">Tất cả tôn xưng</option>
                        <option value="parents">Cha / Mẹ</option>
                        <option value="spouse">Vợ / Chồng</option>
                        <option value="siblings">Anh / Chị / Em</option>
                        <option value="children">Con</option>
                      </select>

                      <select
                        value={generation}
                        onChange={(event) => setGeneration(event.target.value)}
                        aria-label="Lọc theo đời thứ"
                      >
                        <option value="all">Tất cả các đời</option>
                        {familyGenerations.map((item) => (
                          <option value={item.members[0].generation} key={item.label}>
                            Đời thứ {item.members[0].generation}
                          </option>
                        ))}
                      </select>

                      {focusMember && (
                        <span className="family-focus-badge">
                          Tâm điểm: <strong>{focusMember.name}</strong>
                        </span>
                      )}
                    </div>

                    <div className="family-tree">
                      {threeGenRows.map((row, index) => (
                        <div className={`family-generation family-generation--${index + 1}`} key={row.key}>
                          <p>{row.label}</p>
                          <div>
                            {row.items.map((member) => {
                              const matched = isMemberMatched(member)
                              const kinship = focusMember ? getKinshipTitle(member, focusMember) : ''
                              return (
                                <button
                                  type="button"
                                  key={member.id}
                                  onClick={() => handleFocusMember(member.id)}
                                  className={`family-member${member.id === focusMember?.id ? ' is-current' : ''}${matched ? ' is-matched' : ' is-dimmed'}`}
                                >
                                  <span>{kinship} · {formatSouthernRankLabel(member)}</span>
                                  <strong>{member.name}</strong>
                                  <small>
                                    {member.birth_year ? `${member.birth_year} — ${member.death_year ?? 'nay'}` : 'Chưa cập nhật'}
                                  </small>
                                </button>
                              )
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
                <img className="family-scroll__roller family-scroll__roller--left" src={scrollRollerImage} alt="" />
                <img className="family-scroll__roller family-scroll__roller--right" src={scrollRollerImage} alt="" />
                <img className="family-scroll__tie" src={scrollKnotImage} alt="" />
              </section>
            ) : tab === 'members' ? (
              <section className="family-members" aria-labelledby="family-members-title">
                <header className="family-members__heading">
                  <div><h2 id="family-members-title">Thành viên gia phả</h2><p>Danh sách các thành viên trong gia phả để tra cứu và quản lý hồ sơ đầy đủ.</p></div>
                  <img src={phoenixDividerImage} alt="" />
                </header>
                <div className="family-members__filters">
                  <label><span aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg></span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm theo tên" /></label>
                  <select value={generation} onChange={(event) => setGeneration(event.target.value)} aria-label="Lọc theo đời"><option value="all">Tất cả các đời</option>{familyGenerations.map((item) => <option value={item.members[0].generation} key={item.label}>Đời thứ {item.members[0].generation}</option>)}</select>
                  {isAdmin && (
                    <label className="family-members__hidden-toggle">
                      <input type="checkbox" checked={showHidden} onChange={(event) => setShowHidden(event.target.checked)} />
                      <span>Hiện hồ sơ đã ẩn</span>
                    </label>
                  )}
                  {isAdmin && <button type="button" onClick={() => openEditor()}>＋ Thêm người</button>}
                </div>
                <div className="family-members__layout">
                  <div className="family-member-table">
                    <div className="family-member-table__head"><strong>Họ và tên</strong><strong>Đời</strong><strong>Cha mẹ</strong></div>
                    {visibleMembers.map((member) => (
                      <button className={`${selectedMember?.id === member.id ? 'is-selected' : ''}${member.is_hidden ? ' is-hidden-row' : ''}`} type="button" key={member.id} onClick={() => setSelectedId(member.id)}>
                        <span className="family-avatar">
                          <img className={member.portrait_url ? 'is-portrait' : ''} src={member.portrait_url || avatarIcon} alt="" />
                        </span>
                        <strong>
                          {member.honorific ? `${member.honorific} — ` : ''}{member.name}
                          {member.is_hidden && <em className="family-badge-hidden">Đã ẩn</em>}
                        </strong>
                        <span>{member.generation}</span>
                        <span>{[memberName(member.father_id), memberName(member.mother_id)].filter((name) => name !== 'Chưa cập nhật').join(', ') || '—'}</span>
                      </button>
                    ))}
                    {!visibleMembers.length && <p className="family-member-table__empty">Không tìm thấy thành viên phù hợp.</p>}
                  </div>
                  {selectedMember && (
                    <aside className="family-profile">
                      <h3>Hồ sơ gia phả</h3>
                      <div className="family-profile__person">
                        <span className="family-avatar family-avatar--large">
                          <img className={selectedMember.portrait_url ? 'is-portrait' : ''} src={selectedMember.portrait_url || avatarIcon} alt="" />
                        </span>
                        <div>
                          <strong>{selectedMember.honorific ? `${selectedMember.honorific} — ` : ''}{selectedMember.name}</strong>
                          <small>Đời {selectedMember.generation}{selectedMember.is_hidden ? ' · Đã ẩn' : ''}</small>
                        </div>
                      </div>
                      <dl>
                        <div><dt>Cha mẹ</dt><dd>{[memberName(selectedMember.father_id), memberName(selectedMember.mother_id)].filter((name) => name !== 'Chưa cập nhật').join(', ') || 'Chưa cập nhật'}</dd></div>
                        <div><dt>Hôn phối</dt><dd>{memberName(selectedMember.spouse_id)}</dd></div>
                        <div><dt>Thứ bậc</dt><dd>{selectedMember.southern_rank || 'Chưa cập nhật'}</dd></div>
                        <div><dt>Năm sinh/mất</dt><dd>{selectedMember.birth_year ?? '—'} / {selectedMember.death_year ?? '—'}</dd></div>
                        {selectedMember.death_year && (
                          <>
                            <div><dt>Tôn xưng</dt><dd>{selectedMember.honorific || 'Chưa cập nhật'}</dd></div>
                            <div><dt>Ngày giỗ âm</dt><dd>{selectedMember.lunar_day && selectedMember.lunar_month ? `${selectedMember.lunar_day}/${selectedMember.lunar_month}` : 'Chưa cập nhật'}</dd></div>
                            <div><dt>Giờ cúng</dt><dd>{selectedMember.default_worship_time?.slice(0, 5) ?? '10:00'}</dd></div>
                            <div><dt>Vị trí mộ</dt><dd>{selectedMember.grave_location || 'Chưa cập nhật'}</dd></div>
                          </>
                        )}
                        <div><dt>Món yêu thích</dt><dd>{selectedMember.favorite_foods.join(', ') || 'Chưa cập nhật'}</dd></div>
                      </dl>
                      <div className="family-profile__actions">
                        {isAdmin && <button type="button" onClick={() => openEditor(selectedMember)}>✎&nbsp; Chỉnh sửa hồ sơ</button>}
                        {selectedMember.death_year && !selectedMember.is_hidden && (
                          <button type="button" onClick={() => { setSelectedId(selectedMember.id); setTab('tablet') }}>❖&nbsp; Xem bài vị số</button>
                        )}
                        {isAdmin && selectedMember.death_year && (
                          <button type="button" className="is-secondary" disabled={togglingHidden} onClick={() => { void handleToggleHidden(selectedMember) }}>
                            {selectedMember.is_hidden ? '↺ Hiện lại' : '◌ Ẩn hồ sơ'}
                          </button>
                        )}
                        <button type="button" onClick={() => { setFocusId(selectedMember.id); setTab('tree') }}>⌘&nbsp; Xem trên phả đồ</button>
                      </div>
                    </aside>
                  )}
                </div>
              </section>
            ) : (
              <DigitalTabletPanel
                members={members}
                selectedId={selectedId}
                onSelect={setSelectedId}
                isAdmin={isAdmin}
                onEditMember={openEditor}
              />
            )}
          </main>
        </div>
      </div>

          {draft && (
            <div
              className="family-editor-backdrop"
              role="dialog"
              aria-modal="true"
              aria-labelledby="family-editor-title"
              onMouseDown={(event) => event.target === event.currentTarget && setDraft(null)}
              onKeyDown={(event) => { if (event.key === 'Escape') setDraft(null) }}
            >
              <form className="family-editor" noValidate onSubmit={(event) => { event.preventDefault(); void saveEditor() }}>
                <h2 id="family-editor-title">{draft.id ? 'Chỉnh sửa hồ sơ' : 'Thêm thành viên'}</h2>
                <div className="family-editor__fields">
                  <label>Họ và tên<input ref={(el) => { fieldRefs.current.name = el }} aria-invalid={Boolean(fieldErrors.name)} value={draft.name} onChange={(event) => setField('name', event.target.value)} maxLength={120} />{fieldErrors.name && <span className="family-editor__error">{fieldErrors.name}</span>}</label>
                  <label>Vai trò<input ref={(el) => { fieldRefs.current.role = el }} aria-invalid={Boolean(fieldErrors.role)} value={draft.role} onChange={(event) => setField('role', event.target.value)} maxLength={80} />{fieldErrors.role && <span className="family-editor__error">{fieldErrors.role}</span>}</label>
                  <label>Đời thứ<input ref={(el) => { fieldRefs.current.generation = el }} aria-invalid={Boolean(fieldErrors.generation)} type="number" min="1" max="20" value={draft.generation} onChange={(event) => setField('generation', Number(event.target.value))} />{fieldErrors.generation && <span className="family-editor__error">{fieldErrors.generation}</span>}</label>
                  <label>Thứ bậc Nam Bộ<select value={draft.southern_rank ?? ''} onChange={(event) => setField('southern_rank', event.target.value || null)}><option value="">Chưa cập nhật</option>{['Hai', 'Ba', 'Tư', 'Năm', 'Sáu', 'Bảy', 'Tám', 'Chín', 'Út'].map((rank) => <option key={rank}>{rank}</option>)}</select></label>
                  <label>Năm sinh<input ref={(el) => { fieldRefs.current.birth_year = el }} aria-invalid={Boolean(fieldErrors.birth_year)} type="number" min="1800" max={new Date().getFullYear()} value={draft.birth_year ?? ''} onChange={(event) => setField('birth_year', event.target.value ? Number(event.target.value) : null)} />{fieldErrors.birth_year && <span className="family-editor__error">{fieldErrors.birth_year}</span>}</label>
                  <label>Năm mất<input ref={(el) => { fieldRefs.current.death_year = el }} aria-invalid={Boolean(fieldErrors.death_year)} type="number" min="1800" max={new Date().getFullYear()} value={draft.death_year ?? ''} onChange={(event) => setField('death_year', event.target.value ? Number(event.target.value) : null)} />{fieldErrors.death_year && <span className="family-editor__error">{fieldErrors.death_year}</span>}</label>
                  <label>Cha<select disabled={draft.generation <= 1} value={draft.generation <= 1 ? '' : (draft.father_id ?? '')} onChange={(event) => setField('father_id', event.target.value || null)}><option value="">{draft.generation <= 1 ? 'Đời 1 không có cha trong phả đồ' : 'Chưa cập nhật'}</option>{draft.generation > 1 && members.filter((item) => item.id !== draft.id && item.id !== draft.spouse_id && (item.generation === draft.generation - 1 || item.id === draft.father_id)).map((item) => <option value={item.id} key={item.id}>{item.name} (Đời {item.generation})</option>)}</select></label>
                  <label>Mẹ<select disabled={draft.generation <= 1} value={draft.generation <= 1 ? '' : (draft.mother_id ?? '')} onChange={(event) => setField('mother_id', event.target.value || null)}><option value="">{draft.generation <= 1 ? 'Đời 1 không có mẹ trong phả đồ' : 'Chưa cập nhật'}</option>{draft.generation > 1 && members.filter((item) => item.id !== draft.id && item.id !== draft.spouse_id && (item.generation === draft.generation - 1 || item.id === draft.mother_id)).map((item) => <option value={item.id} key={item.id}>{item.name} (Đời {item.generation})</option>)}</select></label>
                  <label>Vợ/chồng<select value={draft.spouse_id ?? ''} onChange={(event) => setField('spouse_id', event.target.value || null)}><option value="">Chưa cập nhật</option>{members.filter((item) => item.id !== draft.id).map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label>
                  <label>Món ăn yêu thích<input value={foodText} onChange={(event) => setFoodText(event.target.value)} placeholder="Bánh tét, chè trôi nước" /></label>
                  {draft.death_year !== null && (
                    <>
                      <label>
                        Tôn xưng Nam Bộ
                        <input
                          list="honorific-suggestions"
                          value={draft.honorific ?? ''}
                          onChange={(event) => setField('honorific', event.target.value || null)}
                          placeholder="Ông Hai, Bà Cố..."
                          maxLength={60}
                        />
                        <datalist id="honorific-suggestions">
                          {HONORIFIC_SUGGESTIONS.map((item) => <option key={item} value={item} />)}
                        </datalist>
                      </label>
                      <label>Năm mất âm lịch<input ref={(el) => { fieldRefs.current.death_lunar_year = el }} aria-invalid={Boolean(fieldErrors.death_lunar_year)} type="number" min="1800" max={new Date().getFullYear()} value={draft.death_lunar_year ?? ''} onChange={(event) => setField('death_lunar_year', event.target.value ? Number(event.target.value) : null)} />{fieldErrors.death_lunar_year && <span className="family-editor__error">{fieldErrors.death_lunar_year}</span>}</label>
                      <label>Tháng mất<select value={draft.death_lunar_leap ? 'leap' : 'regular'} onChange={(event) => setField('death_lunar_leap', event.target.value === 'leap')}><option value="regular">Tháng thường</option><option value="leap">Tháng nhuận</option></select></label>
                      <label>Cúng khi có hai tháng cùng số<select value={draft.leap_policy ?? 'regular'} onChange={(event) => setField('leap_policy', event.target.value as 'regular' | 'leap' | 'both')}><option value="regular">Tháng chính (tháng thường)</option><option value="leap">Tháng nhuận; không có thì dùng tháng thường</option><option value="both">Cả tháng chính và tháng nhuận</option></select></label>
                      <label>Giờ Tiên thường<input ref={(el) => { fieldRefs.current.eve_worship_time = el }} aria-invalid={Boolean(fieldErrors.eve_worship_time)} type="time" value={draft.eve_worship_time?.slice(0, 5) ?? '17:00'} onChange={(event) => setField('eve_worship_time', event.target.value)} />{fieldErrors.eve_worship_time && <span className="family-editor__error">{fieldErrors.eve_worship_time}</span>}</label>
                      <p className="family-editor__full">Tiên thường trước Chính giỗ một ngày. Giỗ đầu và giỗ hết tính theo năm âm kế tiếp, không đếm đủ 12/24 tháng. Bổ sung năm mất âm lịch để phân loại giỗ.</p>
                      <label>Ngày giỗ âm<input ref={(el) => { fieldRefs.current.lunar_day = el }} aria-invalid={Boolean(fieldErrors.lunar_day)} type="number" min="1" max="30" value={draft.lunar_day ?? ''} onChange={(event) => setField('lunar_day', event.target.value ? Number(event.target.value) : null)} />{fieldErrors.lunar_day && <span className="family-editor__error">{fieldErrors.lunar_day}</span>}</label>
                      <label>Tháng giỗ âm<input ref={(el) => { fieldRefs.current.lunar_month = el }} aria-invalid={Boolean(fieldErrors.lunar_month)} type="number" min="1" max="12" value={draft.lunar_month ?? ''} onChange={(event) => setField('lunar_month', event.target.value ? Number(event.target.value) : null)} />{fieldErrors.lunar_month && <span className="family-editor__error">{fieldErrors.lunar_month}</span>}</label>
                      <label>Giờ Chính giỗ<input ref={(el) => { fieldRefs.current.default_worship_time = el }} aria-invalid={Boolean(fieldErrors.default_worship_time)} type="time" value={draft.default_worship_time?.slice(0, 5) ?? '10:00'} onChange={(event) => setField('default_worship_time', event.target.value)} />{fieldErrors.default_worship_time && <span className="family-editor__error">{fieldErrors.default_worship_time}</span>}</label>
                      <label>
                        Ảnh thờ (URL hoặc tải lên)
                        <div className="family-editor__portrait-row">
                          <input
                            value={draft.portrait_url ?? ''}
                            onChange={(event) => setField('portrait_url', event.target.value || null)}
                            placeholder="https://..."
                          />
                          <label className="family-editor__upload-btn">
                            {uploadingPortrait ? 'Đang tải…' : 'Chọn ảnh'}
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp,image/gif"
                              disabled={uploadingPortrait}
                              onChange={(event) => {
                                void handlePortraitUpload(event.target.files?.[0])
                                event.target.value = ''
                              }}
                            />
                          </label>
                        </div>
                      </label>
                      <label>Vị trí mộ phần<input value={draft.grave_location} onChange={(event) => setField('grave_location', event.target.value)} placeholder="Nghĩa trang Bình Hưng Hòa, Khu A..." maxLength={200} /></label>
                      <label className="family-editor__full">
                        Link / Tọa độ Google Maps
                        <div className="family-editor__map-row">
                          <input
                            value={draft.grave_map_url ?? ''}
                            onChange={(event) => setField('grave_map_url', event.target.value || null)}
                            placeholder="https://maps.google.com/... hoặc 10.795, 106.602"
                            maxLength={300}
                          />
                          <button
                            type="button"
                            className="family-editor__mini-btn"
                            disabled={locatingGps}
                            onClick={handleGetCurrentLocation}
                          >
                            {locatingGps ? 'Đang lấy…' : '📍 Lấy GPS'}
                          </button>
                          <button
                            type="button"
                            className="family-editor__mini-btn"
                            onClick={() => {
                              const url = buildGraveSearchUrl(draft)
                              if (!url) {
                                setFormError('Hãy nhập Vị trí mộ phần hoặc Tọa độ/Link trước khi xem bản đồ.')
                                return
                              }
                              window.open(url, '_blank', 'noopener,noreferrer')
                            }}
                          >
                            🗺️ Tìm / Xem thử
                          </button>
                        </div>
                      </label>
                      <label className="family-editor__full">Tiểu sử<textarea rows={3} value={draft.biography} onChange={(event) => setField('biography', event.target.value)} placeholder="Tóm tắt cuộc đời, công đức..." maxLength={2000} /></label>
                    </>
                  )}
                </div>
                {formError && <p role="alert">{formError}</p>}
                <div className="family-editor__actions"><button type="button" onClick={() => setDraft(null)}>Hủy</button><button type="submit" disabled={saving || uploadingPortrait}>{saving ? 'Đang lưu…' : 'Lưu hồ sơ'}</button></div>
              </form>
            </div>
          )}
    </div>
  )
}
