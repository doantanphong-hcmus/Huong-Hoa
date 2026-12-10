import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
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
import { buildFullTreeRows, buildThreeGenRows } from './familyTreeLayout'
import type { ConnectorLine } from './familyTreeLayout'
import {
  createEmptyMemberDraft,
  findMatchingMembers,
  mergeMemberIntoDraft,
  partitionQuickAddCandidates,
  validateEditorFields,
} from './tabletQuickAdd'
import type { EditorMode } from './tabletQuickAdd'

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

function getBoxInCanvas(el: HTMLElement, canvas: HTMLElement) {
  let x = 0
  let y = 0
  let node: HTMLElement | null = el
  while (node && node !== canvas) {
    x += node.offsetLeft
    y += node.offsetTop
    node = node.offsetParent as HTMLElement | null
  }
  return {
    top: y,
    bottom: y + el.offsetHeight,
    centerX: x + el.offsetWidth / 2,
    centerY: y + el.offsetHeight / 2,
  }
}

function scrollViewportToTreeRoot(
  viewport: HTMLElement,
  zoomBox: HTMLElement,
  canvas: HTMLElement,
  zoom: number,
  behavior: ScrollBehavior,
) {
  const rootRow = canvas.querySelector<HTMLElement>('.family-generation__row')
  const rootCenterCanvasX = rootRow ? getBoxInCanvas(rootRow, canvas).centerX : canvas.scrollWidth / 2
  const targetCenterX = rootCenterCanvasX * zoom + zoomBox.offsetLeft
  const maxLeft = Math.max(0, viewport.scrollWidth - viewport.clientWidth)
  const targetLeft = Math.max(0, Math.min(maxLeft, Math.round(targetCenterX - viewport.clientWidth / 2)))
  if (behavior === 'auto') {
    viewport.scrollLeft = targetLeft
    viewport.scrollTop = 0
  } else {
    viewport.scrollTo({ left: targetLeft, top: 0, behavior })
  }
}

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
  const hasOpenedTreeRef = useRef(false)
  const [selectedId, setSelectedId] = useState('')
  const [draft, setDraft] = useState<FamilyMemberDraft | null>(null)
  const [editorMode, setEditorMode] = useState<EditorMode>('member')
  const [tabletSource, setTabletSource] = useState<'new' | 'existing'>('new')
  const [unhideOnSave, setUnhideOnSave] = useState(false)
  const [allowDuplicateName, setAllowDuplicateName] = useState(false)
  const [duplicatePromptOpen, setDuplicatePromptOpen] = useState(false)
  const touchedFieldsRef = useRef<Set<keyof FamilyMemberDraft>>(new Set())
  const dialogRef = useRef<HTMLDialogElement | null>(null)
  const pointerStartedOutsideRef = useRef(false)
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
  const [treeView, setTreeView] = useState<'full' | 'three'>('full')
  const [treeZoom, setTreeZoom] = useState<'auto' | 'fit' | number>('auto')
  const [fitScale, setFitScale] = useState(1)
  const [scrollScale, setScrollScale] = useState(1)
  const [canvasSize, setCanvasSize] = useState({ width: 0, height: 0 })
  const [viewportWidth, setViewportWidth] = useState(0)
  const [isPanning, setIsPanning] = useState(false)
  const [connectorPaths, setConnectorPaths] = useState<ConnectorLine[]>([])
  const contentRef = useRef<HTMLElement | null>(null)
  const treeViewportRef = useRef<HTMLDivElement | null>(null)
  const treeZoomBoxRef = useRef<HTMLDivElement | null>(null)
  const treeCanvasRef = useRef<HTMLDivElement | null>(null)
  const shouldCenterScrollRef = useRef(true)
  const prevRowCountRef = useRef(0)
  const pendingZoomCenterRef = useRef<{ canvasX: number; canvasY: number } | null>(null)
  const panDragRef = useRef<{
    active: boolean
    dragged: boolean
    startX: number
    startY: number
    startScrollLeft: number
    startScrollTop: number
  }>({ active: false, dragged: false, startX: 0, startY: 0, startScrollLeft: 0, startScrollTop: 0 })
  const suppressClickUntilRef = useRef(0)

  const treeMembers = useMemo(() => members.filter((member) => !member.is_hidden), [members])
  const visibleMembers = useMemo(
    () =>
      members.filter(
        (member) =>
          (showHidden && isAdmin ? true : !member.is_hidden) &&
          (generation === 'all' || member.generation === Number(generation)) &&
          member.name.toLocaleLowerCase('vi').includes(query.trim().toLocaleLowerCase('vi')),
      ),
    [members, showHidden, isAdmin, generation, query],
  )

  const focusMember = useMemo(() => {
    return (
      treeMembers.find((m) => m.id === focusId) ??
      treeMembers.find((m) => m.id === selectedId) ??
      treeMembers[0]
    )
  }, [treeMembers, focusId, selectedId])

  const fullTreeRows = useMemo(() => buildFullTreeRows(treeMembers), [treeMembers])
  const threeGenRows = useMemo(
    () => buildThreeGenRows(treeMembers, focusMember),
    [treeMembers, focusMember],
  )
  const displayedRows = treeView === 'full' ? fullTreeRows : threeGenRows
  const autoScale = fitScale < 0.52 ? 0.62 : fitScale
  const effectiveTreeZoom =
    treeZoom === 'fit' ? fitScale : treeZoom === 'auto' ? autoScale : treeZoom
  const hasHorizontalOverflow =
    canvasSize.width > 0 &&
    viewportWidth > 0 &&
    Math.round(canvasSize.width * effectiveTreeZoom) > Math.max(0, viewportWidth - 32)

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

  const centerTreeViewport = (behavior: ScrollBehavior = 'auto') => {
    const viewport = treeViewportRef.current
    const zoomBox = treeZoomBoxRef.current
    const canvas = treeCanvasRef.current
    if (!viewport || !zoomBox || !canvas) return
    scrollViewportToTreeRoot(viewport, zoomBox, canvas, effectiveTreeZoom, behavior)
  }

  const panTreeHorizontally = (direction: -1 | 1) => {
    const viewport = treeViewportRef.current
    if (!viewport) return
    const delta = Math.max(240, Math.round(viewport.clientWidth * 0.65)) * direction
    viewport.scrollBy({ left: delta, behavior: 'smooth' })
  }

  const handleFocusMember = (memberId: string, scrollIntoView = false) => {
    setFocusId(memberId)
    setSelectedId(memberId)
    if (scrollIntoView) {
      window.requestAnimationFrame(() => {
        const viewport = treeViewportRef.current
        const canvas = treeCanvasRef.current
        const zoomBox = treeZoomBoxRef.current
        const target = canvas?.querySelector<HTMLElement>(`[data-member-id="${memberId}"]`)
        if (!viewport || !canvas || !zoomBox || !target) return
        const box = getBoxInCanvas(target, canvas)
        const cx = box.centerX * effectiveTreeZoom + zoomBox.offsetLeft
        const cy = box.centerY * effectiveTreeZoom + zoomBox.offsetTop
        const maxLeft = Math.max(0, viewport.scrollWidth - viewport.clientWidth)
        const maxTop = Math.max(0, viewport.scrollHeight - viewport.clientHeight)
        viewport.scrollTo({
          left: Math.max(0, Math.min(maxLeft, cx - viewport.clientWidth / 2)),
          top: Math.max(0, Math.min(maxTop, cy - viewport.clientHeight / 2)),
          behavior: 'smooth',
        })
      })
    }
  }

  const handleFitTree = () => {
    pendingZoomCenterRef.current = null
    if (treeZoom === 'fit') {
      centerTreeViewport('smooth')
      return
    }
    shouldCenterScrollRef.current = true
    setTreeZoom('fit')
  }

  const stepTreeZoom = (delta: number) => {
    const viewport = treeViewportRef.current
    const zoomBox = treeZoomBoxRef.current
    const base = effectiveTreeZoom
    const next = Math.max(0.15, Math.min(1.4, Math.round((base + delta) * 20) / 20))
    if (next === base) return
    if (viewport && zoomBox) {
      pendingZoomCenterRef.current = {
        canvasX: (viewport.scrollLeft + viewport.clientWidth / 2 - zoomBox.offsetLeft) / base,
        canvasY: (viewport.scrollTop + viewport.clientHeight / 2 - zoomBox.offsetTop) / base,
      }
    }
    shouldCenterScrollRef.current = false
    setTreeZoom(next)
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

  const quickAddCandidates = useMemo(() => partitionQuickAddCandidates(members), [members])
  const matchingExistingMembers = useMemo(
    () => (draft && !draft.id ? findMatchingMembers(draft.name, members) : []),
    [draft, members],
  )
  const showWorshipFields = editorMode === 'tablet-add' || draft?.death_year !== null

  const resetEditorTransientState = () => {
    setFormError('')
    setFieldErrors({})
    setUnhideOnSave(false)
    setAllowDuplicateName(false)
    setDuplicatePromptOpen(false)
    touchedFieldsRef.current = new Set()
  }

  const openEditor = (member?: FamilyMemberRecord) => {
    if (!isAdmin) return
    setEditorMode('member')
    setTabletSource('new')
    resetEditorTransientState()
    setFoodText(member?.favorite_foods.join(', ') ?? '')
    setDraft(member ? { ...member } : createEmptyMemberDraft())
  }

  const openTabletQuickAdd = () => {
    if (!isAdmin) return
    setEditorMode('tablet-add')
    setTabletSource('new')
    resetEditorTransientState()
    setFoodText('')
    setDraft(createEmptyMemberDraft())
  }

  const closeEditor = () => {
    setDraft(null)
    setFoodText('')
    resetEditorTransientState()
  }

  const requestCloseDialog = () => {
    const dialog = dialogRef.current
    if (dialog?.open) {
      dialog.close()
    } else {
      closeEditor()
    }
  }

  const setField = <K extends keyof FamilyMemberDraft>(key: K, value: FamilyMemberDraft[K]) => {
    touchedFieldsRef.current.add(key)
    setFormError('')
    if (key === 'name') {
      setAllowDuplicateName(false)
      setDuplicatePromptOpen(false)
    }
    setFieldErrors((prev) => {
      if (!prev[key]) return prev
      const next = { ...prev }
      delete next[key]
      return next
    })
    setDraft((current) => {
      if (!current) return null
      if (key === 'death_year' && value === null && editorMode !== 'tablet-add') {
        return { ...current, death_year: null, lunar_day: null, lunar_month: null, death_lunar_year: null, death_lunar_leap: false }
      }
      if (key === 'generation' && Number(value) <= 1) {
        return { ...current, generation: Number(value), father_id: null, mother_id: null }
      }
      return { ...current, [key]: value }
    })
  }

  const switchTabletSource = (nextSource: 'new' | 'existing') => {
    if (!draft) return
    setTabletSource(nextSource)
    setFormError('')
    setFieldErrors({})
    setDuplicatePromptOpen(false)
    setAllowDuplicateName(false)
    if (nextSource === 'new' && draft.id) {
      touchedFieldsRef.current = new Set()
      setUnhideOnSave(false)
      setFoodText('')
      setDraft(createEmptyMemberDraft())
    }
  }

  const linkExistingMember = (member: FamilyMemberRecord) => {
    if (!draft) return
    const merged = mergeMemberIntoDraft(member, draft, foodText, touchedFieldsRef.current)
    setDraft(merged.draft)
    setFoodText(merged.foodText)
    setTabletSource('existing')
    setUnhideOnSave(member.is_hidden)
    setAllowDuplicateName(false)
    setDuplicatePromptOpen(false)
    setFieldErrors({})
    setFormError('')
  }

  const openExistingTabletForEdit = (member: FamilyMemberRecord) => {
    setEditorMode('member')
    setTabletSource('new')
    resetEditorTransientState()
    setFoodText(member.favorite_foods.join(', '))
    setDraft({ ...member })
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

  const commitSave = async (
    targetDraft: FamilyMemberDraft,
    targetFoodText: string,
    shouldUnhide: boolean,
  ) => {
    setSaving(true)
    setFormError('')
    let savedId = targetDraft.id
    try {
      const id = await onSaveMember({
        ...targetDraft,
        father_id: targetDraft.generation <= 1 ? null : targetDraft.father_id,
        mother_id: targetDraft.generation <= 1 ? null : targetDraft.mother_id,
        favorite_foods: targetFoodText
          .split(',')
          .map((food) => food.trim())
          .filter(Boolean),
      })
      savedId = id
      if (shouldUnhide) {
        await onToggleHidden(id, false)
      }
      setSelectedId(id)
      requestCloseDialog()
    } catch (cause) {
      if (savedId && !targetDraft.id) {
        setDraft((current) => (current ? { ...current, id: savedId } : current))
      }
      setFormError(cause instanceof Error ? cause.message : 'Không lưu được hồ sơ.')
    } finally {
      setSaving(false)
    }
  }

  const saveEditor = async (options?: { bypassDuplicateCheck?: boolean }) => {
    if (!draft) return
    const errors = validateEditorFields(draft, editorMode)
    const firstErrorKey = (Object.keys(errors) as Array<keyof FamilyMemberDraft>)[0]
    if (firstErrorKey) {
      setFieldErrors(errors)
      setFormError('')
      setDuplicatePromptOpen(false)
      const target = fieldRefs.current[firstErrorKey]
      target?.focus()
      target?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
      return
    }
    const validationError = validateMemberDates(draft)
    if (validationError) {
      setFormError(validationError)
      setDuplicatePromptOpen(false)
      return
    }
    if (
      !options?.bypassDuplicateCheck &&
      !draft.id &&
      !allowDuplicateName &&
      matchingExistingMembers.length > 0
    ) {
      setDuplicatePromptOpen(true)
      return
    }
    await commitSave(draft, foodText, unhideOnSave)
  }

  const mergeAndSaveExisting = async (member: FamilyMemberRecord) => {
    if (!draft) return
    const merged = mergeMemberIntoDraft(member, draft, foodText, touchedFieldsRef.current)
    const errors = validateEditorFields(merged.draft, editorMode)
    const firstErrorKey = (Object.keys(errors) as Array<keyof FamilyMemberDraft>)[0]
    setDraft(merged.draft)
    setFoodText(merged.foodText)
    setTabletSource('existing')
    setUnhideOnSave(member.is_hidden)
    setDuplicatePromptOpen(false)
    if (firstErrorKey) {
      setFieldErrors(errors)
      setFormError('Vui lòng kiểm tra lại thông tin sau khi gộp hồ sơ.')
      const target = fieldRefs.current[firstErrorKey]
      target?.focus()
      target?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
      return
    }
    const validationError = validateMemberDates(merged.draft)
    if (validationError) {
      setFormError(validationError)
      return
    }
    await commitSave(merged.draft, merged.foodText, member.is_hidden)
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
    hasOpenedTreeRef.current = true
    setTreeOpen(false)
    const delay = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 60
    treeTimer.current = window.setTimeout(() => setTreeOpen(true), delay)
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
    const dialog = dialogRef.current
    if (!dialog) return
    if (draft) {
      if (!dialog.open) dialog.showModal()
    } else if (dialog.open) {
      dialog.close()
    }
  }, [draft])

  useEffect(() => {
    if (tab !== 'tree') {
      window.clearTimeout(treeTimer.current)
      return undefined
    }
    shouldCenterScrollRef.current = true
    if (!hasOpenedTreeRef.current) {
      revealTree()
    } else {
      setTreeOpen(true)
    }
    return () => window.clearTimeout(treeTimer.current)
  }, [tab])

  useEffect(() => {
    if (tab !== 'tree') return undefined
    const viewport = treeViewportRef.current
    if (!viewport) return undefined
    const handleWheel = (event: WheelEvent) => {
      if (event.ctrlKey || event.metaKey) return
      const canScrollH = viewport.scrollWidth > viewport.clientWidth + 2
      const canScrollV = viewport.scrollHeight > viewport.clientHeight + 2
      if (canScrollH && !canScrollV && Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
        event.preventDefault()
        viewport.scrollLeft += event.deltaY
      }
    }
    viewport.addEventListener('wheel', handleWheel, { passive: false })
    return () => viewport.removeEventListener('wheel', handleWheel)
  }, [tab])

  useEffect(() => {
    const container = contentRef.current
    if (!container) return undefined
    const updateScrollScale = () => {
      const width = container.clientWidth
      if (width > 0) {
        const nextScale = Number(Math.min(1, width / 1672).toFixed(4))
        setScrollScale((prev) => (prev === nextScale ? prev : nextScale))
      }
    }
    updateScrollScale()
    const observer = new ResizeObserver(updateScrollScale)
    observer.observe(container)
    return () => observer.disconnect()
  }, [tab])

  useLayoutEffect(() => {
    if (tab !== 'tree') return
    const canvas = treeCanvasRef.current
    const viewport = treeViewportRef.current
    if (!canvas || !viewport) return

    const canvasW = canvas.scrollWidth
    const canvasH = canvas.scrollHeight
    const viewW = viewport.clientWidth
    const viewH = viewport.clientHeight
    if (canvasW > 0 && canvasH > 0) {
      setCanvasSize((prev) => (prev.width === canvasW && prev.height === canvasH ? prev : { width: canvasW, height: canvasH }))
      if (viewW > 0 && viewH > 0) {
        setViewportWidth((prev) => (prev === viewW ? prev : viewW))
        const nextFit = Number(Math.max(0.14, Math.min(1, (viewW - 36) / canvasW, (viewH - 28) / canvasH)).toFixed(3))
        setFitScale((prev) => (prev === nextFit ? prev : nextFit))
      }
    }
    if (prevRowCountRef.current === 0 && displayedRows.length > 0) {
      shouldCenterScrollRef.current = true
    }
    prevRowCountRef.current = displayedRows.length

    const boxes = new Map<string, ReturnType<typeof getBoxInCanvas>>()
    canvas.querySelectorAll<HTMLElement>('[data-member-id]').forEach((el) => {
      const id = el.dataset.memberId
      if (id) boxes.set(id, getBoxInCanvas(el, canvas))
    })

    const groups = new Map<string, { px: number; py: number; stemStartY: number; children: Array<{ cx: number; cy: number }> }>()
    for (const row of displayedRows) {
      for (const unit of row.units) {
        for (const member of unit.spouse ? [unit.primary, unit.spouse] : [unit.primary]) {
          const childBox = boxes.get(member.id)
          if (!childBox) continue
          const fatherBox = member.father_id ? boxes.get(member.father_id) : undefined
          const motherBox = member.mother_id ? boxes.get(member.mother_id) : undefined
          if (!fatherBox && !motherBox) continue

          let px = 0
          let py = 0
          let stemStartY = 0
          if (fatherBox && motherBox) {
            px = (fatherBox.centerX + motherBox.centerX) / 2
            py = Math.max(fatherBox.bottom, motherBox.bottom)
            stemStartY = Math.abs(fatherBox.centerY - motherBox.centerY) < 20 ? fatherBox.centerY : py
          } else {
            const parentBox = (fatherBox ?? motherBox)!
            px = parentBox.centerX
            py = parentBox.bottom
            stemStartY = py
          }

          if (childBox.top <= py + 4) continue
          const key = `${Math.round(px)}:${Math.round(py)}`
          const entry = groups.get(key) ?? { px, py, stemStartY, children: [] }
          entry.children.push({ cx: childBox.centerX, cy: childBox.top })
          groups.set(key, entry)
        }
      }
    }

    const lines: ConnectorLine[] = []
    groups.forEach((group, key) => {
      const minChildY = Math.min(...group.children.map((c) => c.cy))
      const busY = Math.round(group.py + (minChildY - group.py) * 0.45)
      if (group.children.length === 1 && Math.abs(group.children[0].cx - group.px) < 2) {
        lines.push({
          key,
          d: `M ${group.px.toFixed(1)} ${group.stemStartY.toFixed(1)} V ${group.children[0].cy.toFixed(1)}`,
        })
        return
      }
      const minX = Math.min(group.px, ...group.children.map((c) => c.cx))
      const maxX = Math.max(group.px, ...group.children.map((c) => c.cx))
      const segments = [
        `M ${group.px.toFixed(1)} ${group.stemStartY.toFixed(1)} V ${busY}`,
        `M ${minX.toFixed(1)} ${busY} H ${maxX.toFixed(1)}`,
        ...group.children.map((c) => `M ${c.cx.toFixed(1)} ${busY} V ${c.cy.toFixed(1)}`),
      ]
      lines.push({ key, d: segments.join(' ') })
    })

    setConnectorPaths((prev) =>
      prev.length === lines.length &&
      prev.every((item, idx) => item.key === lines[idx].key && item.d === lines[idx].d)
        ? prev
        : lines,
    )
  }, [tab, displayedRows, treeOpen])

  useLayoutEffect(() => {
    if (tab !== 'tree') return
    const viewport = treeViewportRef.current
    const zoomBox = treeZoomBoxRef.current
    const canvas = treeCanvasRef.current
    if (!viewport || !zoomBox || !canvas || canvasSize.width === 0 || displayedRows.length === 0) return
    if (canvas.scrollWidth !== canvasSize.width || canvas.scrollHeight !== canvasSize.height) return

    if (pendingZoomCenterRef.current) {
      const { canvasX, canvasY } = pendingZoomCenterRef.current
      pendingZoomCenterRef.current = null
      const maxLeft = Math.max(0, viewport.scrollWidth - viewport.clientWidth)
      const maxTop = Math.max(0, viewport.scrollHeight - viewport.clientHeight)
      viewport.scrollLeft = Math.max(
        0,
        Math.min(maxLeft, Math.round(canvasX * effectiveTreeZoom + zoomBox.offsetLeft - viewport.clientWidth / 2)),
      )
      viewport.scrollTop = Math.max(
        0,
        Math.min(maxTop, Math.round(canvasY * effectiveTreeZoom + zoomBox.offsetTop - viewport.clientHeight / 2)),
      )
      return
    }

    if (shouldCenterScrollRef.current) {
      shouldCenterScrollRef.current = false
      scrollViewportToTreeRoot(viewport, zoomBox, canvas, effectiveTreeZoom, 'auto')
    }
  }, [tab, effectiveTreeZoom, canvasSize.width, canvasSize.height, displayedRows])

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
            {tab === 'tree' && (
              <div className="family-toolbar__actions">
                <div className="family-zoom-group" role="group" aria-label="Thu phóng phả đồ">
                  <button
                    type="button"
                    disabled={effectiveTreeZoom <= 0.15}
                    onClick={() => stepTreeZoom(-0.1)}
                    aria-label="Thu nhỏ phả đồ"
                  >
                    −
                  </button>
                  <span>{Math.round(effectiveTreeZoom * 100)}%</span>
                  <button
                    type="button"
                    disabled={effectiveTreeZoom >= 1.4}
                    onClick={() => stepTreeZoom(0.1)}
                    aria-label="Phóng to phả đồ"
                  >
                    ＋
                  </button>
                </div>
                <button type="button" onClick={handleFitTree}>⛶&nbsp; Vừa khung</button>
                <button type="button" onClick={() => window.print()}>▣&nbsp; In phả đồ</button>
              </div>
            )}
          </div>

          <main ref={contentRef} className={`family-content${tab === 'tree' ? ' family-content--tree' : ''}`}>
            {error && <p className="family-load-error" role="alert">{error}</p>}
            {tab === 'tree' ? (
              <div
                className="family-scroll-frame"
                style={{
                  width: Math.round(1672 * scrollScale),
                  height: Math.round(941 * scrollScale),
                }}
              >
                <section
                  className={`family-scroll${treeOpen ? ' is-open' : ''}`}
                  style={scrollScale < 1 ? { transform: `scale(${scrollScale})` } : undefined}
                  aria-label="Gia phả nhà họ Đoàn"
                >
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
                                      handleFocusMember(person.id, true)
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

                        <button
                          type="button"
                          className={`family-view-toggle${treeView === 'full' ? ' is-active' : ''}`}
                          onClick={() => {
                            shouldCenterScrollRef.current = true
                            pendingZoomCenterRef.current = null
                            setTreeZoom('auto')
                            setTreeView((current) => current === 'full' ? 'three' : 'full')
                          }}
                          aria-pressed={treeView === 'full'}
                        >
                          {treeView === 'full' ? `Toàn bộ (${familyGenerations.length} đời)` : '3 đời quanh tâm điểm'}
                        </button>

                        {focusMember && (
                          <span className="family-focus-badge">
                            Tâm điểm: <strong>{focusMember.name}</strong>
                          </span>
                        )}
                      </div>

                      <div
                        ref={treeViewportRef}
                        className={`family-tree-viewport${isPanning ? ' is-dragging' : ''}`}
                        onPointerDown={(event) => {
                          if (event.pointerType !== 'mouse' || event.button !== 0) return
                          const viewport = treeViewportRef.current
                          if (!viewport) return
                          panDragRef.current = {
                            active: true,
                            dragged: false,
                            startX: event.clientX,
                            startY: event.clientY,
                            startScrollLeft: viewport.scrollLeft,
                            startScrollTop: viewport.scrollTop,
                          }
                        }}
                        onPointerMove={(event) => {
                          const drag = panDragRef.current
                          const viewport = treeViewportRef.current
                          if (!drag.active || !viewport) return
                          if (!drag.dragged && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) <= 5) return
                          if (!drag.dragged) {
                            drag.dragged = true
                            setIsPanning(true)
                          }
                          const factor = scrollScale > 0 ? scrollScale : 1
                          viewport.scrollLeft = drag.startScrollLeft - (event.clientX - drag.startX) / factor
                          viewport.scrollTop = drag.startScrollTop - (event.clientY - drag.startY) / factor
                        }}
                        onPointerUp={() => {
                          if (panDragRef.current.dragged) {
                            suppressClickUntilRef.current = Date.now() + 90
                          }
                          panDragRef.current.active = false
                          panDragRef.current.dragged = false
                          setIsPanning(false)
                        }}
                        onPointerCancel={() => {
                          panDragRef.current.active = false
                          panDragRef.current.dragged = false
                          setIsPanning(false)
                        }}
                        onClickCapture={(event) => {
                          if (Date.now() <= suppressClickUntilRef.current) {
                            event.stopPropagation()
                            event.preventDefault()
                          }
                        }}
                      >
                        <div
                          ref={treeZoomBoxRef}
                          className="family-tree-zoom-box"
                          style={
                            canvasSize.width > 0 && canvasSize.height > 0
                              ? {
                                  width: Math.ceil(canvasSize.width * effectiveTreeZoom),
                                  height: Math.ceil(canvasSize.height * effectiveTreeZoom),
                                }
                              : undefined
                          }
                        >
                          <div
                            ref={treeCanvasRef}
                            className={`family-tree-canvas${treeView === 'full' ? ' is-full' : ' is-three'}`}
                            style={
                              effectiveTreeZoom !== 1
                                ? { transform: `scale(${effectiveTreeZoom})` }
                                : undefined
                            }
                          >
                            {canvasSize.width > 0 && canvasSize.height > 0 && (
                              <svg
                                className="family-tree__links"
                                width={canvasSize.width}
                                height={canvasSize.height}
                                viewBox={`0 0 ${canvasSize.width} ${canvasSize.height}`}
                                aria-hidden="true"
                              >
                                {connectorPaths.map((line) => (
                                  <path key={line.key} d={line.d} />
                                ))}
                              </svg>
                            )}
                            {displayedRows.map((row, index) => {
                              const renderCard = (member: FamilyMemberRecord) => {
                                const matched = isMemberMatched(member)
                                const kinship = focusMember ? getKinshipTitle(member, focusMember) : ''
                                return (
                                  <button
                                    type="button"
                                    key={member.id}
                                    data-member-id={member.id}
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
                              }
                              return (
                                <div className={`family-generation family-generation--${Math.min(index + 1, 5)}`} key={row.key}>
                                  <p>{row.label}</p>
                                  <div className="family-generation__row">
                                    {row.units.map((unit) => (
                                      unit.spouse ? (
                                        <div className="family-couple" key={unit.key}>
                                          {renderCard(unit.primary)}
                                          {renderCard(unit.spouse)}
                                        </div>
                                      ) : (
                                        <div className="family-single" key={unit.key}>
                                          {renderCard(unit.primary)}
                                        </div>
                                      )
                                    ))}
                                  </div>
                                </div>
                              )
                            })}
                          </div>
                        </div>
                      </div>
                      {hasHorizontalOverflow && (
                        <div className="family-tree-pan" role="group" aria-label="Cuộn ngang phả đồ">
                          <button type="button" onClick={() => panTreeHorizontally(-1)} aria-label="Cuộn sang trái">◀ Trái</button>
                          <button type="button" onClick={() => centerTreeViewport('smooth')}>⌖ Về gốc</button>
                          <button type="button" onClick={() => panTreeHorizontally(1)} aria-label="Cuộn sang phải">Phải ▶</button>
                        </div>
                      )}
                    </div>
                  </div>
                  <img className="family-scroll__roller family-scroll__roller--left" src={scrollRollerImage} alt="" />
                  <img className="family-scroll__roller family-scroll__roller--right" src={scrollRollerImage} alt="" />
                  <img className="family-scroll__tie" src={scrollKnotImage} alt="" />
                </section>
              </div>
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
                onAddWorshipPerson={openTabletQuickAdd}
              />
            )}
          </main>
        </div>
      </div>

          {draft && (() => {
            const isOutsideDialog = (
              event: ReactPointerEvent<HTMLDialogElement>,
              dialog: HTMLDialogElement,
            ) => {
              const rect = dialog.getBoundingClientRect()
              return (
                event.clientX < rect.left ||
                event.clientX > rect.right ||
                event.clientY < rect.top ||
                event.clientY > rect.bottom
              )
            }
            const totalExistingCandidates =
              quickAddCandidates.living.length + quickAddCandidates.hiddenDeceased.length
            const dialogTitle =
              editorMode === 'tablet-add'
                ? draft.id
                  ? 'Cập nhật bài vị thờ cúng'
                  : 'Thêm người thờ cúng'
                : draft.id
                  ? 'Chỉnh sửa hồ sơ'
                  : 'Thêm thành viên'

            return (
              <dialog
                ref={dialogRef}
                className="family-editor-dialog"
                aria-labelledby="family-editor-title"
                onClose={closeEditor}
                onPointerDown={(event) => {
                  const dialog = dialogRef.current
                  pointerStartedOutsideRef.current = Boolean(
                    dialog && event.target === dialog && isOutsideDialog(event, dialog),
                  )
                }}
                onPointerUp={(event) => {
                  const dialog = dialogRef.current
                  if (
                    pointerStartedOutsideRef.current &&
                    dialog &&
                    event.target === dialog &&
                    isOutsideDialog(event, dialog)
                  ) {
                    dialog.close()
                  }
                  pointerStartedOutsideRef.current = false
                }}
              >
                <form
                  className="family-editor"
                  aria-labelledby="family-editor-title"
                  noValidate
                  onSubmit={(event) => {
                    event.preventDefault()
                    void saveEditor()
                  }}
                >
                  <h1 id="family-editor-title">{dialogTitle}</h1>
                  <div className="family-editor__fields">
                    {editorMode === 'tablet-add' && (
                      <fieldset className="family-editor__source family-editor__full">
                        <legend>Cách thêm vào Bài vị số</legend>
                        <div className="family-editor__radio-row">
                          <label className="family-editor__radio">
                            <input
                              type="radio"
                              name="tablet-add-source"
                              value="new"
                              checked={tabletSource === 'new'}
                              onChange={() => switchTabletSource('new')}
                            />
                            <span>Thêm người mới (tự động cập nhật vào Thành viên)</span>
                          </label>
                          <label className="family-editor__radio">
                            <input
                              type="radio"
                              name="tablet-add-source"
                              value="existing"
                              checked={tabletSource === 'existing'}
                              onChange={() => switchTabletSource('existing')}
                            />
                            <span>Chọn từ danh sách thành viên ({totalExistingCandidates})</span>
                          </label>
                        </div>

                        {tabletSource === 'existing' && (
                          <div className="family-editor__existing-picker">
                            {totalExistingCandidates > 0 ? (
                              <label>
                                Thành viên trong gia phả
                                <select
                                  value={draft.id ?? ''}
                                  onChange={(event) => {
                                    const picked = members.find((item) => item.id === event.target.value)
                                    if (picked) {
                                      linkExistingMember(picked)
                                    } else {
                                      switchTabletSource('new')
                                      setTabletSource('existing')
                                    }
                                  }}
                                >
                                  <option value="">-- Chọn thành viên để đưa vào Bài vị số --</option>
                                  {quickAddCandidates.living.length > 0 && (
                                    <optgroup label="Thành viên hiện có (chưa có năm mất)">
                                      {quickAddCandidates.living.map((item) => (
                                        <option key={item.id} value={item.id}>
                                          {item.name} (Đời {item.generation}{item.birth_year ? ` · Sinh ${item.birth_year}` : ''})
                                        </option>
                                      ))}
                                    </optgroup>
                                  )}
                                  {quickAddCandidates.hiddenDeceased.length > 0 && (
                                    <optgroup label="Hồ sơ đã mất đang bị ẩn">
                                      {quickAddCandidates.hiddenDeceased.map((item) => (
                                        <option key={item.id} value={item.id}>
                                          {item.name} (Đời {item.generation} · Mất {item.death_year} — đang ẩn)
                                        </option>
                                      ))}
                                    </optgroup>
                                  )}
                                </select>
                              </label>
                            ) : (
                              <p className="family-editor__hint">
                                Tất cả thành viên trong danh sách đều đã có bài vị số đang hiển thị. Bạn có thể chọn &ldquo;Thêm người mới&rdquo; ở trên.
                              </p>
                            )}
                            {draft.id && (
                              <p className="family-editor__linked-note" role="status">
                                Đang cập nhật hồ sơ có sẵn của <strong>{draft.name}</strong> (Đời {draft.generation}) — các quan hệ gia phả hiện có sẽ được giữ nguyên.
                                {unhideOnSave ? ' Hồ sơ sẽ được hiện lại trên Bài vị số.' : ''}
                              </p>
                            )}
                          </div>
                        )}
                      </fieldset>
                    )}

                    <label>
                      <span>Họ và tên <span className="family-editor__req" aria-hidden="true">*</span></span>
                      <input
                        ref={(el) => { fieldRefs.current.name = el }}
                        autoFocus={editorMode === 'member' || tabletSource === 'new'}
                        required
                        aria-invalid={Boolean(fieldErrors.name)}
                        aria-describedby={fieldErrors.name ? 'err-member-name' : undefined}
                        value={draft.name}
                        onChange={(event) => setField('name', event.target.value)}
                        maxLength={120}
                      />
                      {fieldErrors.name && <span id="err-member-name" className="family-editor__error">{fieldErrors.name}</span>}
                    </label>

                    <label>
                      <span>
                        Năm mất
                        {editorMode === 'tablet-add' && <span className="family-editor__req" aria-hidden="true"> *</span>}
                      </span>
                      <input
                        ref={(el) => { fieldRefs.current.death_year = el }}
                        required={editorMode === 'tablet-add'}
                        aria-invalid={Boolean(fieldErrors.death_year)}
                        aria-describedby={fieldErrors.death_year ? 'err-member-death-year' : undefined}
                        type="number"
                        min="1800"
                        max={new Date().getFullYear()}
                        value={draft.death_year ?? ''}
                        onChange={(event) => setField('death_year', event.target.value ? Number(event.target.value) : null)}
                      />
                      {fieldErrors.death_year && <span id="err-member-death-year" className="family-editor__error">{fieldErrors.death_year}</span>}
                    </label>

                    {!draft.id && matchingExistingMembers.length > 0 && (
                      <div className="family-editor__match-alert family-editor__full" role="status" aria-live="polite">
                        <strong>
                          Phát hiện {matchingExistingMembers.length} thành viên trùng tên &ldquo;{draft.name.trim()}&rdquo; trong danh sách thành viên:
                        </strong>
                        <ul>
                          {matchingExistingMembers.map((match) => (
                            <li key={match.id}>
                              <span>
                                <strong>{match.name}</strong> · Đời {match.generation}
                                {match.birth_year ? ` · Sinh ${match.birth_year}` : ''}
                                {match.death_year !== null
                                  ? match.is_hidden
                                    ? ` · Mất ${match.death_year} (đang ẩn)`
                                    : ` · Mất ${match.death_year} (đã có bài vị số)`
                                  : ' · Chưa có năm mất'}
                              </span>
                              {match.death_year === null ? (
                                <button
                                  type="button"
                                  className="family-editor__mini-btn"
                                  onClick={() => linkExistingMember(match)}
                                >
                                  Dùng hồ sơ này
                                </button>
                              ) : match.is_hidden ? (
                                <button
                                  type="button"
                                  className="family-editor__mini-btn"
                                  onClick={() => linkExistingMember(match)}
                                >
                                  Hiện lại &amp; cập nhật
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  className="family-editor__mini-btn"
                                  onClick={() => openExistingTabletForEdit(match)}
                                >
                                  Mở cập nhật bài vị
                                </button>
                              )}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    <label>Vai trò<input ref={(el) => { fieldRefs.current.role = el }} aria-invalid={Boolean(fieldErrors.role)} value={draft.role} onChange={(event) => setField('role', event.target.value)} maxLength={80} />{fieldErrors.role && <span className="family-editor__error">{fieldErrors.role}</span>}</label>
                    <label>Đời thứ<input ref={(el) => { fieldRefs.current.generation = el }} aria-invalid={Boolean(fieldErrors.generation)} type="number" min="1" max="20" value={draft.generation} onChange={(event) => setField('generation', Number(event.target.value))} />{fieldErrors.generation && <span className="family-editor__error">{fieldErrors.generation}</span>}</label>
                    <label>Thứ bậc Nam Bộ<select value={draft.southern_rank ?? ''} onChange={(event) => setField('southern_rank', event.target.value || null)}><option value="">Chưa cập nhật</option>{['Hai', 'Ba', 'Tư', 'Năm', 'Sáu', 'Bảy', 'Tám', 'Chín', 'Út'].map((rank) => <option key={rank}>{rank}</option>)}</select></label>
                    <label>Năm sinh<input ref={(el) => { fieldRefs.current.birth_year = el }} aria-invalid={Boolean(fieldErrors.birth_year)} type="number" min="1800" max={new Date().getFullYear()} value={draft.birth_year ?? ''} onChange={(event) => setField('birth_year', event.target.value ? Number(event.target.value) : null)} />{fieldErrors.birth_year && <span className="family-editor__error">{fieldErrors.birth_year}</span>}</label>
                    <label>Cha<select disabled={draft.generation <= 1} value={draft.generation <= 1 ? '' : (draft.father_id ?? '')} onChange={(event) => setField('father_id', event.target.value || null)}><option value="">{draft.generation <= 1 ? 'Đời 1 không có cha trong phả đồ' : 'Chưa cập nhật'}</option>{draft.generation > 1 && members.filter((item) => item.id !== draft.id && item.id !== draft.spouse_id && (item.generation === draft.generation - 1 || item.id === draft.father_id)).map((item) => <option value={item.id} key={item.id}>{item.name} (Đời {item.generation})</option>)}</select></label>
                    <label>Mẹ<select disabled={draft.generation <= 1} value={draft.generation <= 1 ? '' : (draft.mother_id ?? '')} onChange={(event) => setField('mother_id', event.target.value || null)}><option value="">{draft.generation <= 1 ? 'Đời 1 không có mẹ trong phả đồ' : 'Chưa cập nhật'}</option>{draft.generation > 1 && members.filter((item) => item.id !== draft.id && item.id !== draft.spouse_id && (item.generation === draft.generation - 1 || item.id === draft.mother_id)).map((item) => <option value={item.id} key={item.id}>{item.name} (Đời {item.generation})</option>)}</select></label>
                    <label>Vợ/chồng<select value={draft.spouse_id ?? ''} onChange={(event) => setField('spouse_id', event.target.value || null)}><option value="">Chưa cập nhật</option>{members.filter((item) => item.id !== draft.id).map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label>
                    <label>Món ăn yêu thích<input value={foodText} onChange={(event) => setFoodText(event.target.value)} placeholder="Bánh tét, chè trôi nước" /></label>
                    {showWorshipFields && (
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

                  {duplicatePromptOpen && matchingExistingMembers.length > 0 && (
                    <div className="family-editor__confirm" role="alert">
                      <p>
                        <strong>Xác nhận tránh trùng hồ sơ:</strong> Đã có thành viên tên &ldquo;{draft.name.trim()}&rdquo; trong danh sách thành viên. Bạn muốn cập nhật hồ sơ có sẵn hay tạo thêm thành viên mới?
                      </p>
                      <div className="family-editor__confirm-actions">
                        {matchingExistingMembers.map((match) => (
                          <button
                            key={match.id}
                            type="button"
                            className="family-editor__confirm-primary"
                            disabled={saving}
                            onClick={() => { void mergeAndSaveExisting(match) }}
                          >
                            {match.is_hidden
                              ? `Hiện lại & cập nhật "${match.name}" (Đời ${match.generation})`
                              : `Cập nhật "${match.name}" (Đời ${match.generation}${match.death_year ? `, mất ${match.death_year}` : ''})`}
                          </button>
                        ))}
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => {
                            setAllowDuplicateName(true)
                            setDuplicatePromptOpen(false)
                            void saveEditor({ bypassDuplicateCheck: true })
                          }}
                        >
                          Vẫn tạo thành viên mới
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => setDuplicatePromptOpen(false)}
                        >
                          Xem lại
                        </button>
                      </div>
                      {hasHorizontalOverflow && (
                        <div className="family-tree-pan" role="group" aria-label="Cuộn ngang phả đồ">
                          <button type="button" onClick={() => panTreeHorizontally(-1)} aria-label="Cuộn sang trái">◀ Trái</button>
                          <button type="button" onClick={() => centerTreeViewport('smooth')}>⌖ Về gốc</button>
                          <button type="button" onClick={() => panTreeHorizontally(1)} aria-label="Cuộn sang phải">Phải ▶</button>
                        </div>
                      )}
                    </div>
                  )}

                  {formError && <p className="family-editor__form-error" role="alert">{formError}</p>}
                  <div className="family-editor__actions">
                    <button type="button" onClick={requestCloseDialog}>Hủy</button>
                    <button type="submit" disabled={saving || uploadingPortrait}>
                      {saving ? 'Đang lưu…' : editorMode === 'tablet-add' ? 'Lưu bài vị' : 'Lưu hồ sơ'}
                    </button>
                  </div>
                </form>
              </dialog>
            )
          })()}
    </div>
  )
}
