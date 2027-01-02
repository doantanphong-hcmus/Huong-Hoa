import { lazy, Suspense, useMemo, useState } from 'react'
import { memoriesApi, type AuthUser } from '../../lib/api'
import {
  formatV2Vnd,
  v2EventsApi,
  type V2EventDetailResponse,
  type V2EventRsvp,
  type V2EventTask,
} from '../../lib/v2Api'

interface EventDetailViewProps {
  familyId: string
  user: AuthUser
  detail: V2EventDetailResponse
  onBack: () => void
  onRefresh: () => Promise<void>
  onUpgrade: () => void
  onDeleted: () => void
}

const FinanceTab = lazy(() => import('./FinanceTab'))
const PrayerTab = lazy(() => import('./PrayerTab'))
const JournalTab = lazy(() => import('./JournalTab'))

type DetailTab = 'tasks' | 'rsvp' | 'menus' | 'finances' | 'memories' | 'prayers' | 'journal'
type ModalKind = null | 'info' | 'task' | 'rsvp' | 'zalo' | 'menu' | 'memory'

const CATEGORY_LABELS: Record<string, string> = {
  altar: 'Bàn thờ',
  market: 'Đi chợ',
  cooking: 'Nấu cúng',
  logistics: 'Hậu cần',
  cleanup: 'Dọn dẹp',
  other: 'Khác',
}

function formatViDate(iso: string | null): string {
  if (!iso) return ''
  const parts = iso.split('-')
  if (parts.length !== 3) return iso
  return `${Number(parts[2])}/${Number(parts[1])}/${parts[0]}`
}

export default function EventDetailView({
  familyId,
  user,
  detail,
  onBack,
  onRefresh,
  onUpgrade,
  onDeleted,
}: EventDetailViewProps) {
  const {
    event,
    subjects,
    menus,
    tasks,
    rsvps,
    invite_links,
    memories,
    assignees,
    can_edit,
    features,
    default_guests_per_tray,
  } = detail

  const [tab, setTab] = useState<DetailTab>('tasks')
  const [modal, setModal] = useState<ModalKind>(null)
  const [showDoneTasks, setShowDoneTasks] = useState(false)
  const [toast, setToast] = useState('')
  const [errorMsg, setErrorMsg] = useState('')
  const [modalError, setModalError] = useState('')
  const [busy, setBusy] = useState(false)

  // Modal drafts
  const [locName, setLocName] = useState(event.location_name ?? '')
  const [locAddr, setLocAddr] = useState(event.location_address ?? '')
  const [eveTime, setEveTime] = useState(event.eve_time || '17:00')
  const [mainTime, setMainTime] = useState(event.main_time || '10:00')
  const [offeringTrays, setOfferingTrays] = useState(event.offering_trays)
  const [banquetTrays, setBanquetTrays] = useState(event.banquet_trays)
  const [budgetVnd, setBudgetVnd] = useState(event.estimated_budget_vnd)

  const [editingTaskId, setEditingTaskId] = useState<string | null>(null)
  const [taskTitle, setTaskTitle] = useState('')
  const [taskCategory, setTaskCategory] = useState<V2EventTask['category']>('other')
  const [taskDue, setTaskDue] = useState(event.main_solar_date)
  const [taskAssigneeIds, setTaskAssigneeIds] = useState<string[]>([])

  const [rsvpSelf, setRsvpSelf] = useState(!can_edit)
  const [rsvpName, setRsvpName] = useState('')
  const [rsvpPhone, setRsvpPhone] = useState('')
  const [rsvpStatus, setRsvpStatus] = useState<V2EventRsvp['rsvp_status']>('confirmed')
  const [rsvpGuests, setRsvpGuests] = useState(2)
  const [rsvpTribute, setRsvpTribute] = useState('')
  const [generatedLink, setGeneratedLink] = useState<{ token: string; share_path: string } | null>(null)
  const [copiedLink, setCopiedLink] = useState(false)
  const [copiedLinkId, setCopiedLinkId] = useState<string | null>(null)

  const [editingMenuId, setEditingMenuId] = useState<string | null>(null)
  const [menuTrayType, setMenuTrayType] = useState<'offering' | 'banquet'>('offering')
  const [dishName, setDishName] = useState('')
  const [dishNote, setDishNote] = useState('')
  const [dishCost, setDishCost] = useState('')

  const [memTitle, setMemTitle] = useState('')
  const [memContent, setMemContent] = useState('')
  const [memImages, setMemImages] = useState<Array<{ kind: 'image'; name: string; url: string; mime_type: string; size: number }>>([])

  const notify = (msg: string) => {
    setErrorMsg('')
    setToast(msg)
    window.setTimeout(() => setToast((cur) => (cur === msg ? '' : cur)), 3200)
  }

  const closeModal = () => {
    if (busy) return
    setModal(null)
    setModalError('')
  }

  const pendingTasks = useMemo(() => tasks.filter((t) => t.status !== 'done'), [tasks])
  const doneTasks = useMemo(() => tasks.filter((t) => t.status === 'done'), [tasks])
  const confirmedGuests = useMemo(
    () => rsvps.filter((r) => r.rsvp_status === 'confirmed').reduce((sum, r) => sum + (r.guest_count ?? 0), 0),
    [rsvps],
  )
  const suggestedTrays = confirmedGuests > 0 ? Math.ceil(confirmedGuests / default_guests_per_tray) : 0
  const offeringMenus = useMemo(() => menus.filter((m) => m.tray_type === 'offering'), [menus])
  const banquetMenus = useMemo(() => menus.filter((m) => m.tray_type === 'banquet'), [menus])
  const allFavFoods = useMemo(() => subjects.flatMap((s) => s.favorite_foods ?? []), [subjects])
  const activeLinks = useMemo(() => invite_links.filter((l) => !l.revoked_at), [invite_links])

  const lunarDate = event.lunar_day && event.lunar_month
    ? `${event.lunar_day}/${event.lunar_month}${event.is_lunar_leap ? ' nhuận' : ''}/${event.lunar_year} âm lịch`
    : null

  async function handleStatusChange(nextStatus: typeof event.status) {
    setBusy(true)
    setErrorMsg('')
    try {
      await v2EventsApi.update(familyId, event.id, { status: nextStatus })
      await onRefresh()
      notify('Đã cập nhật trạng thái sự kiện.')
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Chưa cập nhật được trạng thái.')
    } finally {
      setBusy(false)
    }
  }

  async function handleSaveInfo(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setModalError('')
    try {
      await v2EventsApi.update(familyId, event.id, {
        location_name: locName.trim() || null,
        location_address: locAddr.trim() || null,
        eve_time: eveTime,
        main_time: mainTime,
        offering_trays: offeringTrays,
        banquet_trays: banquetTrays,
        estimated_budget_vnd: budgetVnd,
      })
      await onRefresh()
      setModal(null)
      notify('Đã lưu thông tin lễ giỗ.')
    } catch (err: unknown) {
      setModalError(err instanceof Error ? err.message : 'Chưa lưu được thông tin.')
    } finally {
      setBusy(false)
    }
  }

  async function handleDeleteEvent() {
    if (!window.confirm(`Xóa kế hoạch "${event.title}"? Toàn bộ công việc, thực đơn và danh sách mời của dịp này sẽ bị xóa.`)) return
    setBusy(true)
    try {
      await v2EventsApi.delete(familyId, event.id)
      onDeleted()
    } catch (err: unknown) {
      setModalError(err instanceof Error ? err.message : 'Chưa xóa được sự kiện.')
      setBusy(false)
    }
  }

  async function handleSaveTask(e: React.FormEvent) {
    e.preventDefault()
    if (!taskTitle.trim()) { setModalError('Vui lòng nhập tên công việc.'); return }
    setBusy(true)
    setModalError('')
    try {
      if (editingTaskId) {
        await v2EventsApi.updateTask(familyId, event.id, editingTaskId, {
          title: taskTitle.trim(),
          category: taskCategory,
          due_date: taskDue || null,
          assignee_ids: taskAssigneeIds,
        })
      } else {
        await v2EventsApi.createTask(familyId, event.id, {
          title: taskTitle.trim(),
          category: taskCategory,
          due_date: taskDue || null,
          assignee_ids: taskAssigneeIds,
        })
      }
      setTaskTitle('')
      setEditingTaskId(null)
      setModal(null)
      await onRefresh()
      notify(editingTaskId ? 'Đã cập nhật công việc.' : 'Đã thêm công việc mới.')
    } catch (err: unknown) {
      setModalError(err instanceof Error ? err.message : 'Chưa lưu được công việc.')
    } finally {
      setBusy(false)
    }
  }

  async function handleTaskStatus(task: V2EventTask, nextStatus: V2EventTask['status']) {
    setErrorMsg('')
    try {
      await v2EventsApi.updateTask(familyId, event.id, task.id, { status: nextStatus })
      await onRefresh()
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Chưa đổi được trạng thái việc.')
    }
  }

  async function handleClaimTask(task: V2EventTask) {
    setErrorMsg('')
    try {
      await v2EventsApi.updateTask(familyId, event.id, task.id, { claim: true })
      await onRefresh()
      notify(`Đã nhận phụ trách "${task.title}".`)
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Chưa nhận được công việc.')
    }
  }

  async function handleUnclaimTask(task: V2EventTask) {
    setErrorMsg('')
    try {
      await v2EventsApi.updateTask(familyId, event.id, task.id, { unclaim: true })
      await onRefresh()
      notify(`Đã rút khỏi việc "${task.title}".`)
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Chưa cập nhật được.')
    }
  }

  async function handleCreateRsvp(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setModalError('')
    try {
      await v2EventsApi.createRsvp(familyId, event.id, {
        household_name: rsvpName.trim() || (rsvpSelf ? `Gia đình ${user.full_name}` : ''),
        contact_phone: rsvpPhone.trim() || null,
        rsvp_status: rsvpStatus,
        guest_count: rsvpStatus === 'confirmed' ? rsvpGuests : null,
        remote_tribute_message: rsvpTribute.trim() || null,
        is_self: rsvpSelf,
      })
      setRsvpName('')
      setRsvpPhone('')
      setRsvpTribute('')
      setModal(null)
      await onRefresh()
      notify('Đã lưu phản hồi tham dự.')
    } catch (err: unknown) {
      setModalError(err instanceof Error ? err.message : 'Chưa lưu được phản hồi.')
    } finally {
      setBusy(false)
    }
  }

  async function handleUpdateRsvpStatus(rsvp: V2EventRsvp, nextStatus: V2EventRsvp['rsvp_status']) {
    try {
      await v2EventsApi.updateRsvp(familyId, event.id, rsvp.id, {
        rsvp_status: nextStatus,
        guest_count: nextStatus === 'confirmed' ? (rsvp.guest_count || 1) : null,
      })
      await onRefresh()
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Chưa cập nhật được phản hồi.')
    }
  }

  async function handleCreateZaloLink() {
    setBusy(true)
    setModalError('')
    try {
      const res = await v2EventsApi.createInviteLink(familyId, event.id, {
        label: `Mời Zalo · ${event.title}`,
        allow_rsvp: true,
        allow_tribute: true,
      })
      try {
        localStorage.setItem(`hh_rsvp_path_${res.link.id}`, res.link.share_path)
      } catch {
        // ignore storage quota
      }
      setGeneratedLink({ token: res.link.token, share_path: res.link.share_path })
      await onRefresh()
    } catch (err: unknown) {
      setModalError(err instanceof Error ? err.message : 'Chưa tạo được link mời.')
    } finally {
      setBusy(false)
    }
  }

  async function handleCopyZaloInvite() {
    if (!generatedLink) return
    const url = `${window.location.origin}${generatedLink.share_path}`
    const text = `Kính mời bà con con cháu về dự ${event.title} vào ngày ${formatViDate(event.main_solar_date)} (${event.main_time}). Xác nhận tham dự hoặc gửi lời nhắn thắp hương từ xa tại: ${url}`
    await navigator.clipboard.writeText(text)
    setCopiedLink(true)
    window.setTimeout(() => setCopiedLink(false), 2400)
  }

  async function handleSaveMenu(e: React.FormEvent) {
    e.preventDefault()
    if (!dishName.trim()) { setModalError('Vui lòng nhập tên món ăn.'); return }
    setBusy(true)
    setModalError('')
    try {
      if (editingMenuId) {
        await v2EventsApi.updateMenu(familyId, event.id, editingMenuId, {
          tray_type: menuTrayType,
          dish_name: dishName.trim(),
          quantity_note: dishNote.trim(),
          estimated_cost_vnd: Number(dishCost) || 0,
        })
      } else {
        await v2EventsApi.addMenu(familyId, event.id, {
          tray_type: menuTrayType,
          dish_name: dishName.trim(),
          quantity_note: dishNote.trim(),
          estimated_cost_vnd: Number(dishCost) || 0,
        })
      }
      setEditingMenuId(null)
      setDishName('')
      setDishNote('')
      setDishCost('')
      setModal(null)
      await onRefresh()
      notify(editingMenuId ? 'Đã cập nhật món ăn.' : 'Đã thêm món vào thực đơn.')
    } catch (err: unknown) {
      setModalError(err instanceof Error ? err.message : 'Chưa lưu được món ăn.')
    } finally {
      setBusy(false)
    }
  }

  async function handleAddFavorites() {
    setBusy(true)
    setErrorMsg('')
    try {
      const res = await v2EventsApi.addMenusFromFavorites(familyId, event.id)
      await onRefresh()
      notify(res.added_count > 0 ? `Đã thêm ${res.added_count} món cụ thích vào Mâm cúng.` : 'Các món cụ thích đều đã có trong thực đơn.')
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Chưa lấy được món cụ thích.')
    } finally {
      setBusy(false)
    }
  }

  async function handleApplySuggestedTrays() {
    setBusy(true)
    try {
      await v2EventsApi.update(familyId, event.id, { banquet_trays: suggestedTrays })
      setBanquetTrays(suggestedTrays)
      await onRefresh()
      notify(`Đã cập nhật số mâm tiệc thành ${suggestedTrays} mâm.`)
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Chưa cập nhật được số mâm.')
    } finally {
      setBusy(false)
    }
  }

  function handlePickMemoryImage(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? [])
    for (const file of files) {
      if (!file.type.startsWith('image/')) continue
      if (file.size > 5 * 1024 * 1024) { setModalError('Mỗi ảnh không quá 5MB.'); continue }
      const reader = new FileReader()
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setMemImages((prev) => [
            ...prev,
            { kind: 'image', name: file.name, url: reader.result as string, mime_type: file.type, size: file.size },
          ])
        }
      }
      reader.readAsDataURL(file)
    }
    e.target.value = ''
  }

  async function handleCreateMemory(e: React.FormEvent) {
    e.preventDefault()
    if (!memTitle.trim() || !memContent.trim()) { setModalError('Vui lòng nhập tiêu đề và nội dung.'); return }
    setBusy(true)
    setModalError('')
    try {
      await memoriesApi.create({
        occasionKey: event.id,
        occasionTitle: event.title,
        title: memTitle.trim(),
        content: memContent.trim(),
        media: memImages.map((m, idx) => ({ id: `img-${idx}`, ...m })),
      })
      setMemTitle('')
      setMemContent('')
      setMemImages([])
      setModal(null)
      await onRefresh()
      notify('Đã lưu ký ức cho dịp giỗ này.')
    } catch (err: unknown) {
      setModalError(err instanceof Error ? err.message : 'Chưa đăng được ký ức.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button type="button" className="prep-back-btn" onClick={onBack}>
        ← Tất cả lễ giỗ
      </button>

      <div className="prep-detail-head">
        <div className="prep-detail-title">
          <h1>{event.title}</h1>
        </div>

        {can_edit && (
          <div className="prep-detail-controls">
            <select
              value={event.status}
              disabled={busy}
              aria-label="Trạng thái dịp giỗ"
              onChange={(e) => void handleStatusChange(e.target.value as typeof event.status)}
            >
              <option value="planned">Lên kế hoạch</option>
              <option value="preparing">Đang chuẩn bị</option>
              <option value="completed">Đã hoàn tất</option>
              <option value="postponed">Tạm hoãn</option>
              <option value="cancelled">Đã hủy</option>
            </select>
            <button
              type="button"
              className="prep-btn-secondary prep-btn-sm"
              style={{ height: 38 }}
              onClick={() => {
                setLocName(event.location_name ?? '')
                setLocAddr(event.location_address ?? '')
                setEveTime(event.eve_time || '17:00')
                setMainTime(event.main_time || '10:00')
                setOfferingTrays(event.offering_trays)
                setBanquetTrays(event.banquet_trays)
                setBudgetVnd(event.estimated_budget_vnd)
                setModalError('')
                setModal('info')
              }}
            >
              Thông tin lễ
            </button>
          </div>
        )}
      </div>

      <dl className="prep-event-facts" aria-label="Thời gian và địa điểm lễ giỗ">
        <div className="prep-event-fact prep-event-fact--main">
          <dt>Chính giỗ</dt>
          <dd className="prep-event-fact-date"><time dateTime={event.main_solar_date}>{formatViDate(event.main_solar_date)}</time><span className="prep-event-fact-time">{event.main_time.slice(0, 5)}</span></dd>
          {lunarDate && <dd className="prep-event-fact-note">{lunarDate}</dd>}
        </div>
        <div className="prep-event-fact">
          <dt>Tiên thường</dt>
          <dd className="prep-event-fact-date"><time dateTime={event.eve_solar_date}>{formatViDate(event.eve_solar_date)}</time><span className="prep-event-fact-time">{event.eve_time.slice(0, 5)}</span></dd>
        </div>
        <div className="prep-event-fact prep-event-fact--place">
          <dt>Địa điểm</dt>
          <dd>{event.location_name || 'Chưa có địa điểm'}</dd>
          {event.location_address && <dd className="prep-event-fact-note">{event.location_address}</dd>}
        </div>
      </dl>

      {errorMsg && (
        <p className="prep-alert" role="alert">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg('')} aria-label="Đóng">×</button>
        </p>
      )}

      <div className="prep-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'tasks'} className={tab === 'tasks' ? 'is-active' : ''} onClick={() => setTab('tasks')}>
          Việc cần lo ({pendingTasks.length})
        </button>
        <button type="button" role="tab" aria-selected={tab === 'rsvp'} className={tab === 'rsvp' ? 'is-active' : ''} onClick={() => setTab('rsvp')}>
          Mời bà con ({rsvps.length})
        </button>
        <button type="button" role="tab" aria-selected={tab === 'menus'} className={tab === 'menus' ? 'is-active' : ''} onClick={() => setTab('menus')}>
          Mâm cỗ ({menus.length})
        </button>
        <button type="button" role="tab" aria-selected={tab === 'finances'} className={tab === 'finances' ? 'is-active' : ''} onClick={() => setTab('finances')}>
          Thu chi
        </button>
        <button type="button" role="tab" aria-selected={tab === 'memories'} className={tab === 'memories' ? 'is-active' : ''} onClick={() => setTab('memories')}>
          Ký ức ({memories.length})
        </button>
        <button type="button" role="tab" aria-selected={tab === 'prayers'} className={tab === 'prayers' ? 'is-active' : ''} onClick={() => setTab('prayers')}>
          Văn khấn
        </button>
        <button type="button" role="tab" aria-selected={tab === 'journal'} className={tab === 'journal' ? 'is-active' : ''} onClick={() => setTab('journal')}>
          Đúc kết
        </button>
      </div>

      {tab === 'finances' && <Suspense fallback={<p role="status">Đang mở sổ thu chi…</p>}>
        <FinanceTab key={`${familyId}:${event.id}`} familyId={familyId} eventId={event.id}
          eventTitle={event.title} recorder={user.full_name || user.email || 'Thành viên'} enabled={Boolean(features.finance)} onUpgrade={onUpgrade} />
      </Suspense>}

      {tab === 'prayers' && <Suspense fallback={<p role="status">Đang mở văn khấn…</p>}>
        <PrayerTab key={`${familyId}:${event.id}`} familyId={familyId} eventId={event.id}
          anniversaryKind={event.anniversary_kind} enabled={Boolean(features.prayer_book)} onUpgrade={onUpgrade} />
      </Suspense>}

      {tab === 'journal' && <Suspense fallback={<p role="status">Đang mở sổ đúc kết…</p>}>
        <JournalTab key={`${familyId}:${event.id}`} familyId={familyId} eventId={event.id} />
      </Suspense>}
      {/* TAB 1: VIỆC CẦN LO */}
      {tab === 'tasks' && (
        <section className="prep-panel">
          <div className="prep-panel-heading">
            <h2>Còn {pendingTasks.length} việc</h2>
            {can_edit && (
              <div className="prep-panel-actions">
                <button
                  type="button"
                  className="prep-btn-primary"
                  onClick={() => {
                    setEditingTaskId(null)
                    setTaskTitle('')
                    setTaskCategory('other')
                    setTaskDue(event.main_solar_date)
                    setTaskAssigneeIds([])
                    setModalError('')
                    setModal('task')
                  }}
                >
                  + Thêm việc
                </button>
              </div>
            )}
          </div>

          {pendingTasks.length === 0 ? (
            <p className="prep-empty">
              Chưa có công việc nào đang chờ. {can_edit ? 'Bấm "+ Thêm việc" để tạo mới và giao cho mọi người.' : ''}
            </p>
          ) : (
            <div className="prep-task-list">
              {pendingTasks.map((task) => {
                const taskAssignees = task.assignees ?? []
                const isMine = taskAssignees.some((a) => a.user_id === user.id)
                const canToggle = can_edit || taskAssignees.length === 0 || isMine
                const assigneeNames = taskAssignees.map((a) => a.full_name).join(', ')
                const now = new Date()
                const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
                const isOverdue = Boolean(task.due_date && task.due_date < todayIso)
                const metaParts = [
                  CATEGORY_LABELS[task.category] ?? '',
                  task.due_date ? `Hạn ${formatViDate(task.due_date)}` : '',
                  assigneeNames ? `Phụ trách: ${assigneeNames}` : 'Chưa có người nhận',
                ].filter(Boolean)
                return (
                  <div key={task.id} className={`prep-task-row${isOverdue ? ' is-overdue' : ''}`}>
                    <button
                      type="button"
                      className="prep-task-check"
                      disabled={!canToggle}
                      onClick={() => void handleTaskStatus(task, 'done')}
                    >
                      <i aria-hidden="true" />
                      <span>
                        <strong>{task.title}</strong>
                        <small>
                          {metaParts.join(' · ')}
                          {isOverdue && <span className="prep-overdue-note"> · Trễ hạn</span>}
                        </small>
                      </span>
                    </button>
                    <div className="prep-row-actions">
                      {!isMine ? (
                        <button type="button" className="is-primary" onClick={() => void handleClaimTask(task)}>
                          Phụ một tay
                        </button>
                      ) : (
                        <button type="button" onClick={() => void handleUnclaimTask(task)}>
                          Rút
                        </button>
                      )}
                      {canToggle && (
                        <select
                          className="prep-inline-select"
                          aria-label={`Trạng thái ${task.title}`}
                          value={task.status}
                          onChange={(e) => void handleTaskStatus(task, e.target.value as V2EventTask['status'])}
                        >
                          <option value="todo">Chưa làm</option>
                          <option value="in_progress">Đang làm</option>
                          <option value="done">Đã xong</option>
                        </select>
                      )}
                      {can_edit && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTaskId(task.id)
                              setTaskTitle(task.title)
                              setTaskCategory(task.category)
                              setTaskDue(task.due_date ?? event.main_solar_date)
                              setTaskAssigneeIds(taskAssignees.map((a) => a.user_id))
                              setModalError('')
                              setModal('task')
                            }}
                          >
                            Sửa
                          </button>
                          <button type="button" className="is-danger" onClick={() => void v2EventsApi.deleteTask(familyId, event.id, task.id).then(onRefresh)}>
                            Xóa
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          <button type="button" className="prep-done-toggle" onClick={() => setShowDoneTasks((v) => !v)}>
            Đã xong · {doneTasks.length} {showDoneTasks ? '▾' : '›'}
          </button>
          {showDoneTasks && doneTasks.length > 0 && (
            <div className="prep-done-list">
              {doneTasks.map((task) => {
                const taskAssignees = task.assignees ?? []
                const canToggle = can_edit || taskAssignees.length === 0 || taskAssignees.some((a) => a.user_id === user.id)
                const assigneeNames = taskAssignees.map((a) => a.full_name).join(', ') || task.assigned_to_name || ''
                return (
                  <div key={task.id} className="prep-done-row">
                    <button type="button" className="prep-done-check" disabled={!canToggle} onClick={() => void handleTaskStatus(task, 'todo')}>
                      <i aria-hidden="true">✓</i>
                      <span>{task.title}</span>
                    </button>
                    {assigneeNames && <span className="prep-done-assignee">{assigneeNames}</span>}
                  </div>
                )
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 2: MỜI BÀ CON */}
      {tab === 'rsvp' && (
        <section className="prep-panel">
          <div className="prep-panel-heading">
            <h2>
              {confirmedGuests} khách về · Đã đặt {event.banquet_trays} mâm tiệc
              {suggestedTrays > 0 ? ` (gợi ý ${suggestedTrays} mâm)` : ''}
            </h2>
            <div className="prep-panel-actions">
              {can_edit && (
                <button type="button" className="prep-btn-secondary" onClick={() => { setModalError(''); setModal('zalo') }}>
                  Link mời Zalo{activeLinks.length > 0 ? ` (${activeLinks.length})` : ''}
                </button>
              )}
              <button
                type="button"
                className="prep-btn-secondary"
                onClick={() => { setRsvpSelf(true); setRsvpName(`Gia đình ${user.full_name}`); setRsvpPhone(''); setRsvpTribute(''); setModalError(''); setModal('rsvp') }}
              >
                Báo hộ nhà mình
              </button>
              {can_edit && (
                <button
                  type="button"
                  className="prep-btn-primary"
                  onClick={() => { setRsvpSelf(false); setRsvpName(''); setRsvpPhone(''); setRsvpTribute(''); setModalError(''); setModal('rsvp') }}
                >
                  + Thêm hộ
                </button>
              )}
            </div>
          </div>

          {rsvps.length === 0 ? (
            <p className="prep-empty">Chưa có hộ gia đình nào phản hồi. Tạo Link mời Zalo hoặc thêm danh sách hộ bà con.</p>
          ) : (
            <div className="prep-invited-list">
              {rsvps.map((r) => {
                const canEditRsvp = can_edit || r.user_id === user.id
                const viaText = r.responded_via === 'guest_link' ? 'Qua link Zalo' : r.responded_via === 'in_app' ? 'Tự báo' : ''
                const info = [
                  r.rsvp_status === 'confirmed' && r.guest_count ? `${r.guest_count} người` : '',
                  r.contact_phone || '',
                  viaText,
                ].filter(Boolean).join(' · ')

                return (
                  <div key={r.id} className="prep-invited-row">
                    <strong>{r.household_name}</strong>
                    <span className="prep-invited-status">{info || 'Chưa có ghi chú'}</span>
                    <div className="prep-row-actions">
                      {canEditRsvp ? (
                        <select
                          className="prep-inline-select"
                          value={r.rsvp_status}
                          onChange={(e) => void handleUpdateRsvpStatus(r, e.target.value as V2EventRsvp['rsvp_status'])}
                        >
                          <option value="confirmed">Có về</option>
                          <option value="maybe">Chưa chắc</option>
                          <option value="declined">Không về</option>
                          <option value="pending">Chưa trả lời</option>
                        </select>
                      ) : (
                        <span className="prep-status-text">
                          {r.rsvp_status === 'confirmed' ? 'Có về' : r.rsvp_status === 'maybe' ? 'Chưa chắc' : r.rsvp_status === 'declined' ? 'Không về' : 'Chưa trả lời'}
                        </span>
                      )}
                      {canEditRsvp && (
                        <button type="button" className="is-danger" onClick={() => void v2EventsApi.deleteRsvp(familyId, event.id, r.id).then(onRefresh)}>
                          Xóa
                        </button>
                      )}
                    </div>
                    {r.remote_tribute_message && (
                      <p className="prep-tribute-quote">“{r.remote_tribute_message}”</p>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 3: MÂM CỖ */}
      {tab === 'menus' && (
        <section className="prep-panel">
          <div className="prep-panel-heading">
            <h2>
              {event.offering_trays} mâm cúng · Đã đặt {event.banquet_trays} mâm tiệc
              {suggestedTrays > 0 ? ` / gợi ý ${suggestedTrays} mâm` : ''}
            </h2>
            {can_edit && (
              <div className="prep-panel-actions">
                {suggestedTrays > 0 && suggestedTrays !== event.banquet_trays && (
                  <button type="button" className="prep-btn-secondary" disabled={busy} onClick={() => void handleApplySuggestedTrays()}>
                    Đặt {suggestedTrays} mâm theo khách
                  </button>
                )}
                {allFavFoods.length > 0 && (
                  <button type="button" className="prep-btn-secondary" disabled={busy} onClick={() => void handleAddFavorites()}>
                    Lấy món cụ thích ({allFavFoods.length})
                  </button>
                )}
                <button type="button" className="prep-btn-primary" onClick={() => { setEditingMenuId(null); setDishName(''); setDishNote(''); setDishCost(''); setModalError(''); setModal('menu') }}>
                  + Thêm món
                </button>
              </div>
            )}
          </div>

          <div className="prep-menu-grid">
            <div className="prep-menu-col">
              <h3>Mâm cúng bàn thờ <small>{offeringMenus.length} món</small></h3>
              {offeringMenus.length === 0 ? (
                <p className="prep-empty">Chưa có món cúng nào.</p>
              ) : (
                offeringMenus.map((m) => (
                  <div key={m.id} className="prep-menu-row">
                    <div>
                      <strong>{m.dish_name}</strong>
                      {(m.quantity_note || m.estimated_cost_vnd > 0) && (
                        <small>{[m.quantity_note, m.estimated_cost_vnd > 0 ? formatV2Vnd(m.estimated_cost_vnd) : ''].filter(Boolean).join(' · ')}</small>
                      )}
                    </div>
                    {can_edit && (
                      <div className="prep-row-actions">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingMenuId(m.id)
                            setMenuTrayType(m.tray_type)
                            setDishName(m.dish_name)
                            setDishNote(m.quantity_note ?? '')
                            setDishCost(m.estimated_cost_vnd > 0 ? String(m.estimated_cost_vnd) : '')
                            setModalError('')
                            setModal('menu')
                          }}
                        >
                          Sửa
                        </button>
                        <button type="button" className="is-danger" onClick={() => void v2EventsApi.deleteMenu(familyId, event.id, m.id).then(onRefresh)}>
                          Xóa
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            <div className="prep-menu-col">
              <h3>Mâm tiệc đãi khách <small>{banquetMenus.length} món</small></h3>
              {banquetMenus.length === 0 ? (
                <p className="prep-empty">Chưa có món tiệc nào.</p>
              ) : (
                banquetMenus.map((m) => (
                  <div key={m.id} className="prep-menu-row">
                    <div>
                      <strong>{m.dish_name}</strong>
                      {(m.quantity_note || m.estimated_cost_vnd > 0) && (
                        <small>{[m.quantity_note, m.estimated_cost_vnd > 0 ? formatV2Vnd(m.estimated_cost_vnd) : ''].filter(Boolean).join(' · ')}</small>
                      )}
                    </div>
                    {can_edit && (
                      <div className="prep-row-actions">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingMenuId(m.id)
                            setMenuTrayType(m.tray_type)
                            setDishName(m.dish_name)
                            setDishNote(m.quantity_note ?? '')
                            setDishCost(m.estimated_cost_vnd > 0 ? String(m.estimated_cost_vnd) : '')
                            setModalError('')
                            setModal('menu')
                          }}
                        >
                          Sửa
                        </button>
                        <button type="button" className="is-danger" onClick={() => void v2EventsApi.deleteMenu(familyId, event.id, m.id).then(onRefresh)}>
                          Xóa
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </section>
      )}

      {/* TAB 4: KÝ ỨC */}
      {tab === 'memories' && (
        <section className="prep-panel">
          <div className="prep-panel-heading">
            <h2>Ký ức dịp giỗ ({memories.length})</h2>
            <button type="button" className="prep-btn-primary" onClick={() => { setMemTitle(''); setMemContent(''); setMemImages([]); setModalError(''); setModal('memory') }}>
              + Đăng ký ức
            </button>
          </div>

          {memories.length === 0 ? (
            <p className="prep-empty">Chưa có ký ức hay ảnh nào được lưu riêng cho dịp giỗ này.</p>
          ) : (
            <div className="memories-grid" style={{ marginTop: 20 }}>
              {memories.map((m) => (
                <article key={m.id} className="memory-card">
                  <div className="memory-card__head">
                    <div className="memory-card__author">
                      <strong>{m.author}</strong>
                      <time>{new Date(m.createdAt).toLocaleDateString('vi-VN')}</time>
                    </div>
                  </div>
                  <h3>{m.title}</h3>
                  <p className="memory-card__content">{m.content}</p>
                  {m.media.length > 0 && (
                    <div className="memory-card__media">
                      {m.media.map((item) => (
                        <img key={item.id} src={item.url} alt={item.name} />
                      ))}
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* ==================== MODALS ==================== */}
      {modal && (
        <div
          className="prep-modal-backdrop"
          role="dialog"
          aria-modal="true"
          onMouseDown={(e) => e.target === e.currentTarget && closeModal()}
        >
          {modal === 'info' && (
            <form className="prep-modal prep-modal--wide" onSubmit={handleSaveInfo}>
              <h2>Thông tin tổ chức lễ</h2>
              <div className="prep-modal__grid2">
                <label>Nơi tổ chức<input value={locName} onChange={(e) => setLocName(e.target.value)} placeholder="Nhà thờ họ / Nhà con cháu" /></label>
                <label>Địa chỉ<input value={locAddr} onChange={(e) => setLocAddr(e.target.value)} placeholder="Số nhà, xã/phường, tỉnh" /></label>
                <label>Giờ Tiên thường<input type="time" value={eveTime} onChange={(e) => setEveTime(e.target.value)} /></label>
                <label>Giờ Chính giỗ<input type="time" value={mainTime} onChange={(e) => setMainTime(e.target.value)} /></label>
                <label>Số mâm cúng (≥ 1)<input type="number" min={1} value={offeringTrays} onChange={(e) => setOfferingTrays(Math.max(1, Number(e.target.value) || 1))} /></label>
                <label>Số mâm tiệc<input type="number" min={0} value={banquetTrays} onChange={(e) => setBanquetTrays(Math.max(0, Number(e.target.value) || 0))} /></label>
              </div>
              <label>
                Dự trù kinh phí (đ)
                <input
                  type="text"
                  inputMode="numeric"
                  value={budgetVnd.toLocaleString('vi-VN')}
                  onChange={(e) => {
                    const amount = Number(e.target.value.replace(/\D/g, ''))
                    if (Number.isSafeInteger(amount)) setBudgetVnd(amount)
                  }}
                />
              </label>
              {modalError && <p className="prep-modal__error" role="alert">{modalError}</p>}
              <div className="prep-modal__actions" style={{ justifyContent: 'space-between' }}>
                {(detail.user_role === 'owner' || detail.user_role === 'admin') ? (
                  <button type="button" className="prep-btn-danger" style={{ height: 40 }} disabled={busy} onClick={() => void handleDeleteEvent()}>
                    Xóa dịp giỗ
                  </button>
                ) : <span />}
                <div style={{ display: 'flex', gap: 10 }}>
                  <button type="button" disabled={busy} onClick={closeModal}>Hủy</button>
                  <button type="submit" disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu'}</button>
                </div>
              </div>
            </form>
          )}

          {modal === 'task' && (
            <form className="prep-modal" onSubmit={handleSaveTask}>
              <h2>{editingTaskId ? 'Sửa công việc' : 'Thêm công việc'}</h2>
              <label>Tên việc *<input autoFocus required value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} placeholder="Ví dụ: Mua hoa huệ, đặt bánh tét" /></label>
              <div className="prep-modal__grid2">
                <label>
                  Nhóm việc
                  <select value={taskCategory} onChange={(e) => setTaskCategory(e.target.value as V2EventTask['category'])}>
                    {Object.entries(CATEGORY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </label>
                <label>
                  Hạn làm (≤ {formatViDate(event.main_solar_date)})
                  <input type="date" max={event.main_solar_date} value={taskDue} onChange={(e) => setTaskDue(e.target.value)} />
                </label>
              </div>
              <div style={{ marginTop: 12 }}>
                <span style={{ fontSize: 14, fontWeight: 600, color: '#2d3f22' }}>
                  Giao việc (có thể chọn nhiều người)
                </span>
                <div className="prep-checklist-box">
                  {assignees.map((a) => {
                    const checked = taskAssigneeIds.includes(a.user_id)
                    return (
                      <label key={a.user_id} className="prep-modal__check" style={{ marginTop: 0 }}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setTaskAssigneeIds((prev) =>
                              checked ? prev.filter((id) => id !== a.user_id) : [...prev, a.user_id],
                            )
                          }
                        />
                        <span>{a.full_name}</span>
                      </label>
                    )
                  })}
                </div>
              </div>
              {modalError && <p className="prep-modal__error" role="alert">{modalError}</p>}
              <div className="prep-modal__actions">
                <button type="button" disabled={busy} onClick={closeModal}>Hủy</button>
                <button type="submit" disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu'}</button>
              </div>
            </form>
          )}

          {modal === 'rsvp' && (
            <form className="prep-modal" onSubmit={handleCreateRsvp}>
              <h2>{rsvpSelf ? 'Xác nhận hộ nhà mình' : 'Thêm hộ gia đình'}</h2>
              <label>Tên hộ gia đình *<input autoFocus required value={rsvpName} onChange={(e) => setRsvpName(e.target.value)} placeholder="Ví dụ: Nhà cô Sáu" /></label>
              <div className="prep-modal__grid2">
                <label>
                  Phản hồi
                  <select value={rsvpStatus} onChange={(e) => setRsvpStatus(e.target.value as V2EventRsvp['rsvp_status'])}>
                    <option value="confirmed">Có về</option>
                    <option value="maybe">Chưa chắc</option>
                    <option value="declined">Không về</option>
                    <option value="pending">Chưa trả lời</option>
                  </select>
                </label>
                {rsvpStatus === 'confirmed' ? (
                  <label>Số người (1–50)<input type="number" min={1} max={50} value={rsvpGuests} onChange={(e) => setRsvpGuests(Math.max(1, Math.min(50, Number(e.target.value) || 1)))} /></label>
                ) : (
                  <label>Số điện thoại<input value={rsvpPhone} onChange={(e) => setRsvpPhone(e.target.value)} placeholder="Không bắt buộc" /></label>
                )}
              </div>
              <label>Lời nhắn thắp hương từ xa<textarea rows={2} maxLength={500} value={rsvpTribute} onChange={(e) => setRsvpTribute(e.target.value)} placeholder="Không bắt buộc..." /></label>
              {modalError && <p className="prep-modal__error" role="alert">{modalError}</p>}
              <div className="prep-modal__actions">
                <button type="button" disabled={busy} onClick={closeModal}>Hủy</button>
                <button type="submit" disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu'}</button>
              </div>
            </form>
          )}

          {modal === 'zalo' && (
            <div className="prep-modal prep-modal--wide">
              <h2>Link mời dự giỗ qua Zalo</h2>
              <p className="prep-empty" style={{ marginTop: 0 }}>
                Gửi link vào nhóm Zalo họ hàng — cô bác mở ra không cần đăng nhập, tự báo số người về và gửi lời nhắn thắp hương từ xa.
              </p>

              {!features.rsvp_links ? (
                <div className="prep-modal__notice">
                  <span>Tính năng này dành cho gói <strong>Gia Tộc</strong> hoặc <strong>Nhà Thờ Tổ</strong>.</span>
                  <button type="button" className="prep-btn-primary prep-btn-sm" onClick={() => { closeModal(); onUpgrade() }}>
                    Xem gói nâng cấp
                  </button>
                </div>
              ) : (
                <>
                  <button type="button" className="prep-btn-primary" disabled={busy} onClick={() => void handleCreateZaloLink()}>
                    {busy ? 'Đang tạo…' : '+ Tạo link mời mới'}
                  </button>

                  {generatedLink && (
                    <div className="prep-link-box">
                      <code>{`${window.location.origin}${generatedLink.share_path}`}</code>
                      <button type="button" className="prep-btn-secondary prep-btn-sm" onClick={() => void handleCopyZaloInvite()}>
                        {copiedLink ? '✓ Đã sao chép tin mời Zalo' : 'Sao chép tin mời Zalo'}
                      </button>
                    </div>
                  )}

                  {activeLinks.length > 0 && (
                    <div className="prep-task-list" style={{ marginTop: 14 }}>
                      {activeLinks.map((l) => {
                        let cachedPath: string | null = null
                        try { cachedPath = localStorage.getItem(`hh_rsvp_path_${l.id}`) } catch { cachedPath = null }
                        return (
                          <div key={l.id} className="prep-menu-row">
                            <div>
                              <strong>{l.label || 'Link mời Zalo'}</strong>
                              <small>Hết hạn {formatViDate(l.expires_at.slice(0, 10))}</small>
                            </div>
                            <div className="prep-row-actions">
                              {cachedPath && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const url = `${window.location.origin}${cachedPath}`
                                    const text = `Kính mời bà con con cháu về dự ${event.title} vào ngày ${formatViDate(event.main_solar_date)} (${event.main_time}). Xác nhận tham dự hoặc gửi lời nhắn thắp hương từ xa tại: ${url}`
                                    void navigator.clipboard.writeText(text)
                                    setCopiedLinkId(l.id)
                                    window.setTimeout(() => setCopiedLinkId((cur) => (cur === l.id ? null : cur)), 2200)
                                  }}
                                >
                                  {copiedLinkId === l.id ? '✓ Đã chép' : 'Sao chép'}
                                </button>
                              )}
                              <button type="button" className="prep-btn-danger" onClick={() => void v2EventsApi.revokeInviteLink(familyId, event.id, l.id).then(onRefresh)}>
                                Thu hồi
                              </button>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </>
              )}

              {modalError && <p className="prep-modal__error" role="alert">{modalError}</p>}
              <div className="prep-modal__actions">
                <button type="button" onClick={closeModal}>Đóng</button>
              </div>
            </div>
          )}

          {modal === 'menu' && (
            <form className="prep-modal" onSubmit={handleSaveMenu}>
              <h2>{editingMenuId ? 'Sửa món ăn' : 'Thêm món vào thực đơn'}</h2>
              <label>
                Loại mâm
                <select value={menuTrayType} onChange={(e) => setMenuTrayType(e.target.value as 'offering' | 'banquet')}>
                  <option value="offering">Mâm cúng bàn thờ</option>
                  <option value="banquet">Mâm tiệc đãi khách</option>
                </select>
              </label>
              <label>Tên món ăn *<input autoFocus required value={dishName} onChange={(e) => setDishName(e.target.value)} placeholder="Ví dụ: Thịt kho tàu, Canh khổ qua" /></label>
              <div className="prep-modal__grid2">
                <label>Ghi chú / Định lượng<input value={dishNote} onChange={(e) => setDishNote(e.target.value)} placeholder="2 tô, ít ngọt..." /></label>
                <label>Ước tính (đ)<input type="number" min={0} step={10000} value={dishCost} onChange={(e) => setDishCost(e.target.value)} placeholder="0" /></label>
              </div>
              {modalError && <p className="prep-modal__error" role="alert">{modalError}</p>}
              <div className="prep-modal__actions">
                <button type="button" disabled={busy} onClick={closeModal}>Hủy</button>
                <button type="submit" disabled={busy}>{busy ? 'Đang lưu…' : 'Thêm món'}</button>
              </div>
            </form>
          )}

          {modal === 'memory' && (
            <form className="prep-modal prep-modal--wide" onSubmit={handleCreateMemory}>
              <h2>Đăng ký ức dịp giỗ</h2>
              <label>Tiêu đề *<input autoFocus required value={memTitle} onChange={(e) => setMemTitle(e.target.value)} placeholder="Ví dụ: Cả nhà sum họp chiều Tiên thường" /></label>
              <label>Nội dung *<textarea required rows={3} value={memContent} onChange={(e) => setMemContent(e.target.value)} placeholder="Ghi lại kỷ niệm hoặc kinh nghiệm cho năm sau..." /></label>
              <div className="memories-upload-row" style={{ marginTop: 12 }}>
                <label className="memories-upload-btn">
                  + Thêm ảnh kỷ niệm
                  <input type="file" accept="image/*" multiple onChange={handlePickMemoryImage} />
                </label>
                {memImages.length > 0 && <span className="memories-upload-hint">Đã chọn {memImages.length} ảnh</span>}
              </div>
              {memImages.length > 0 && (
                <div className="memories-preview-grid" style={{ marginTop: 10 }}>
                  {memImages.map((img, i) => (
                    <div key={i} className="memories-preview-item">
                      <img src={img.url} alt={img.name} />
                      <button type="button" onClick={() => setMemImages((prev) => prev.filter((_, idx) => idx !== i))}>×</button>
                    </div>
                  ))}
                </div>
              )}
              {modalError && <p className="prep-modal__error" role="alert">{modalError}</p>}
              <div className="prep-modal__actions">
                <button type="button" disabled={busy} onClick={closeModal}>Hủy</button>
                <button type="submit" disabled={busy}>{busy ? 'Đang đăng…' : 'Đăng ký ức'}</button>
              </div>
            </form>
          )}
        </div>
      )}

      {toast && (
        <div className="prep-toast" role="status">
          <span>{toast}</span>
          <button type="button" onClick={() => setToast('')}>Đóng</button>
        </div>
      )}
    </>
  )
}
