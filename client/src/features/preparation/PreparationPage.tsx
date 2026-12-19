import { useEffect, useMemo, useState } from 'react'
import type { Dispatch, SetStateAction } from 'react'
import AppHeader from '../../components/AppHeader'
import { preparationsApi } from '../../lib/api'
import type { AuthUser } from '../../lib/api'
import { canToggleMemorialTask, formatTaskAssignee, splitByStatus, validateHouseholdInput } from '../../data/preparation'
import type { Household, MemorialEvent, MemorialTask, Navigate, PreparationAssignee, UpdateOccasion } from '../../types/app'

type ModalType = 'task' | 'edit-task' | 'household' | 'edit-household' | 'invite' | 'feedback'

interface PreparationModalState {
  type: ModalType
  task?: MemorialTask
  household?: Household
}

interface PreparationDraft {
  title?: string
  due?: string
  assigned_to?: string
  name?: string
  response?: string
  people?: string | number
}

interface PreparationModalProps {
  modal: PreparationModalState
  draft: PreparationDraft
  assignees: PreparationAssignee[]
  error: string
  saving: boolean
  setDraft: Dispatch<SetStateAction<PreparationDraft>>
  setError: (msg: string) => void
  onClose: () => void
  onSave: () => void
}

function PreparationModal({ modal, draft, assignees, error, saving, setDraft, setError, onClose, onSave }: PreparationModalProps) {
  const isTask = modal.type === 'task' || modal.type === 'edit-task'
  const isHousehold = modal.type === 'household' || modal.type === 'edit-household'
  const isInvite = modal.type === 'invite'
  const title = modal.type === 'task'
    ? 'Thêm việc'
    : modal.type === 'edit-task'
      ? 'Sửa công việc'
      : modal.type === 'household'
        ? 'Thêm hộ gia đình'
        : modal.type === 'edit-household'
          ? 'Sửa tên hộ gia đình'
          : isInvite
            ? 'Ghi đã mời'
            : 'Ghi phản hồi'

  return (
    <div
      className="prep-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="prep-modal-title"
      onKeyDown={(event) => { if (event.key === 'Escape' && !saving) onClose() }}
      onMouseDown={(event) => event.target === event.currentTarget && !saving && onClose()}
    >
      <form className="prep-modal" noValidate onSubmit={(event) => { event.preventDefault(); onSave() }}>
        <h2 id="prep-modal-title">{title}</h2>
        {isTask && (
          <>
            <label>
              Tên việc
              <input
                autoFocus
                disabled={saving}
                value={draft.title ?? ''}
                onChange={(event) => { setError(''); setDraft({ ...draft, title: event.target.value }) }}
                placeholder="Ví dụ: Đặt bánh tét, mua hoa huệ"
                maxLength={120}
              />
            </label>
            <label>
              Hạn làm (không bắt buộc)
              <input
                disabled={saving}
                value={draft.due ?? ''}
                onChange={(event) => { setError(''); setDraft({ ...draft, due: event.target.value }) }}
                placeholder="12/12/2026"
                maxLength={30}
              />
            </label>
            <label>
              Người phụ trách (không bắt buộc)
              <select
                disabled={saving}
                value={draft.assigned_to ?? ''}
                onChange={(event) => { setError(''); setDraft({ ...draft, assigned_to: event.target.value }) }}
              >
                <option value="">Chưa phân công</option>
                {assignees.map((member) => (
                  <option key={member.user_id} value={member.user_id}>
                    {member.full_name} ({member.role})
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
        {isHousehold && (
          <label>
            Tên hộ gia đình
            <input
              autoFocus
              disabled={saving}
              value={draft.name ?? ''}
              onChange={(event) => { setError(''); setDraft({ ...draft, name: event.target.value }) }}
              placeholder="Ví dụ: Nhà cô Sáu"
              maxLength={100}
            />
          </label>
        )}
        {(isInvite || modal.type === 'feedback') && (
          <>
            <strong className="prep-modal__house">{modal.household?.name}</strong>
            <label>
              Phản hồi
              <select
                disabled={saving}
                value={draft.response ?? 'Chưa trả lời'}
                onChange={(event) => {
                  setError('')
                  const nextResponse = event.target.value
                  setDraft({
                    ...draft,
                    response: nextResponse,
                    people: nextResponse === 'Có về' ? (draft.people || 1) : '',
                  })
                }}
              >
                <option>Chưa trả lời</option>
                <option>Có về</option>
                <option>Không về</option>
              </select>
            </label>
            {draft.response === 'Có về' && (
              <label>
                Số người tham dự
                <input
                  type="number"
                  min="1"
                  max="50"
                  disabled={saving}
                  value={draft.people ?? ''}
                  onChange={(event) => { setError(''); setDraft({ ...draft, people: event.target.value }) }}
                />
              </label>
            )}
          </>
        )}
        {error && <p className="prep-modal__error" role="alert">{error}</p>}
        <div className="prep-modal__actions">
          <button type="button" disabled={saving} onClick={onClose}>Hủy</button>
          <button type="submit" disabled={saving}>{saving ? 'Đang lưu…' : 'Lưu'}</button>
        </div>
      </form>
    </div>
  )
}

interface PreparationPageProps {
  initialId: string
  user: AuthUser
  occasions: MemorialEvent[]
  onUpdateOccasion: UpdateOccasion
  onNavigate: Navigate
  onLogout: () => void
}

export default function PreparationPage({ user, initialId, occasions, onUpdateOccasion, onNavigate, onLogout }: PreparationPageProps) {
  const isAdmin = user.role === 'Admin'
  const [tab, setTab] = useState<'tasks' | 'guests'>('tasks')
  const [doneOpen, setDoneOpen] = useState(false)
  const [invitedOpen, setInvitedOpen] = useState(true)
  const [modal, setModal] = useState<PreparationModalState | null>(null)
  const [draft, setDraft] = useState<PreparationDraft>({})
  const [modalError, setModalError] = useState('')
  const [modalSaving, setModalSaving] = useState(false)
  const [loadingList, setLoadingList] = useState(false)
  const [actionError, setActionError] = useState('')
  const [busyItemId, setBusyItemId] = useState<string | null>(null)
  const [toast, setToast] = useState<MemorialTask | null>(null)
  const [assignees, setAssignees] = useState<PreparationAssignee[]>([])

  const sortedOccasions = useMemo(() => {
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const todayTime = today.getTime()
    return [...occasions].sort((a, b) => {
      const aTime = new Date(`${a.date}T00:00:00`).getTime()
      const bTime = new Date(`${b.date}T00:00:00`).getTime()
      const aUpcoming = aTime >= todayTime
      const bUpcoming = bTime >= todayTime
      if (aUpcoming !== bUpcoming) return aUpcoming ? -1 : 1
      return aUpcoming ? aTime - bTime : bTime - aTime
    })
  }, [occasions])

  const [occasionDate, setOccasionDate] = useState(() => initialId || '')

  useEffect(() => {
    if (!sortedOccasions.length) return
    const exists = sortedOccasions.some((item) => (item.id ?? item.date) === occasionDate)
    if (!occasionDate || !exists) {
      setOccasionDate(initialId || (sortedOccasions[0].id ?? sortedOccasions[0].date))
    }
  }, [sortedOccasions, occasionDate, initialId])

  useEffect(() => {
    if (!toast) return undefined
    const timer = window.setTimeout(() => setToast(null), 5000)
    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    document.documentElement.classList.add('home-is-open')
    window.scrollTo(0, 0)
    return () => {
      document.documentElement.classList.remove('home-is-open')
    }
  }, [])

  const occasion = sortedOccasions.find((item) => (item.id ?? item.date) === occasionDate) ?? sortedOccasions[0]
  const occasionKey = occasion ? (occasion.id ?? occasion.date) : ''

  useEffect(() => {
    let active = true
    void preparationsApi.listAssignees().then((rows) => {
      if (active) setAssignees(rows)
    }).catch(() => {
      // Giữ danh sách rỗng nếu chưa tải được thành viên phụ trách.
    })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!occasionKey) return
    let active = true
    setLoadingList(true)
    setActionError('')
    void preparationsApi.list(occasionKey).then((result) => {
      if (!active) return
      onUpdateOccasion(occasionKey, (item) => ({
        ...item,
        tasks: result.tasks,
        households: result.households,
      }))
    }).catch((error: unknown) => {
      if (!active) return
      setActionError(error instanceof Error ? error.message : 'Chưa tải được danh sách chuẩn bị lễ.')
    }).finally(() => {
      if (active) setLoadingList(false)
    })
    return () => { active = false }
  }, [occasionKey, onUpdateOccasion])

  const tasks = occasion?.tasks ?? []
  const households = occasion?.households ?? []
  const [pendingTasks, doneTasks] = splitByStatus(tasks)
  const [pendingHomes, invitedHomes] = splitByStatus(households, 'invited')

  const openModal = (type: ModalType, target?: { task?: MemorialTask; household?: Household }) => {
    if (!isAdmin) return
    setModalError('')
    setModal({ type, task: target?.task, household: target?.household })
    if (type === 'task') setDraft({ title: '', due: '', assigned_to: '' })
    else if (type === 'edit-task') setDraft({ title: target?.task?.title ?? '', due: target?.task?.due ?? '', assigned_to: target?.task?.assigned_to ?? '' })
    else if (type === 'household') setDraft({ name: '' })
    else if (type === 'edit-household') setDraft({ name: target?.household?.name ?? '' })
    else setDraft({ response: target?.household?.response || 'Chưa trả lời', people: target?.household?.people || 1 })
  }

  const updateItems = <K extends 'tasks' | 'households'>(key: K, updater: (items: MemorialEvent[K]) => MemorialEvent[K]) => {
    if (!occasionKey) return
    onUpdateOccasion(occasionKey, (item) => ({ ...item, [key]: updater(item[key]) }))
  }

  const saveModal = async () => {
    if (!modal || !occasionKey || modalSaving || !isAdmin) return
    setModalError('')
    setActionError('')

    if (modal.type === 'task' || modal.type === 'edit-task') {
      const title = (draft.title ?? '').trim()
      const due = (draft.due ?? '').trim()
      if (!title) {
        setModalError('Vui lòng nhập tên công việc.')
        return
      }
      setModalSaving(true)
      try {
        if (modal.type === 'task') {
          const created = await preparationsApi.createTask({
            occasion_key: occasionKey,
            title,
            due,
            assigned_to: draft.assigned_to || null,
          })
          updateItems('tasks', (items) => [...items, created])
        } else if (modal.task) {
          const updated = await preparationsApi.updateTask(String(modal.task.id), {
            title,
            due,
            assigned_to: draft.assigned_to || null,
          })
          updateItems('tasks', (items) => items.map((item) => item.id === modal.task!.id ? updated : item))
        }
        setModal(null)
      } catch (error) {
        setModalError(error instanceof Error ? error.message : 'Chưa lưu được công việc.')
      } finally {
        setModalSaving(false)
      }
      return
    }

    if (modal.type === 'household' || modal.type === 'edit-household') {
      const name = (draft.name ?? '').trim()
      if (!name) {
        setModalError('Vui lòng nhập tên hộ gia đình.')
        return
      }
      setModalSaving(true)
      try {
        if (modal.type === 'household') {
          const created = await preparationsApi.createHousehold({ occasion_key: occasionKey, name })
          updateItems('households', (items) => [...items, created])
        } else if (modal.household) {
          const updated = await preparationsApi.updateHousehold(String(modal.household.id), { name })
          updateItems('households', (items) => items.map((item) => item.id === modal.household!.id ? updated : item))
        }
        setModal(null)
      } catch (error) {
        setModalError(error instanceof Error ? error.message : 'Chưa lưu được hộ gia đình.')
      } finally {
        setModalSaving(false)
      }
      return
    }

    if ((modal.type === 'invite' || modal.type === 'feedback') && modal.household) {
      const validated = validateHouseholdInput(draft.response, draft.people)
      if (!validated.ok) {
        setModalError(validated.error)
        return
      }
      setModalSaving(true)
      try {
        const updated = await preparationsApi.updateHousehold(String(modal.household.id), {
          invited: true,
          response: validated.response,
          people: validated.people,
        })
        updateItems('households', (items) =>
          items.map((item) => item.id === modal.household!.id ? updated : item),
        )
        setModal(null)
      } catch (error) {
        setModalError(error instanceof Error ? error.message : 'Chưa lưu được phản hồi.')
      } finally {
        setModalSaving(false)
      }
    }
  }

  const toggleTask = async (task: MemorialTask) => {
    if (!canToggleMemorialTask(task, user)) return
    const taskId = String(task.id)
    if (busyItemId === taskId) return
    const nextDone = !task.done
    setActionError('')
    setBusyItemId(taskId)
    try {
      const updated = await preparationsApi.updateTaskStatus(taskId, nextDone)
      updateItems('tasks', (items) => items.map((item) => item.id === task.id ? updated : item))
      if (nextDone) {
        setDoneOpen(true)
        setToast(updated)
      } else if (toast?.id === task.id) {
        setToast(null)
      }
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Chưa cập nhật được trạng thái công việc.')
    } finally {
      setBusyItemId((current) => current === taskId ? null : current)
    }
  }

  const deleteTask = async (task: MemorialTask) => {
    if (!isAdmin) return
    const taskId = String(task.id)
    if (busyItemId === taskId) return
    if (!window.confirm(`Xóa công việc "${task.title}"?`)) return
    setActionError('')
    setBusyItemId(taskId)
    try {
      await preparationsApi.deleteTask(taskId)
      updateItems('tasks', (items) => items.filter((item) => item.id !== task.id))
      if (toast?.id === task.id) setToast(null)
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Chưa xóa được công việc.')
    } finally {
      setBusyItemId((current) => current === taskId ? null : current)
    }
  }

  const deleteHousehold = async (household: Household) => {
    if (!isAdmin) return
    const householdId = String(household.id)
    if (busyItemId === householdId) return
    if (!window.confirm(`Xóa "${household.name}" khỏi danh sách khách mời?`)) return
    setActionError('')
    setBusyItemId(householdId)
    try {
      await preparationsApi.deleteHousehold(householdId)
      updateItems('households', (items) => items.filter((item) => item.id !== household.id))
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Chưa xóa được hộ gia đình.')
    } finally {
      setBusyItemId((current) => current === householdId ? null : current)
    }
  }

  const undoTask = async () => {
    if (!toast || !canToggleMemorialTask(toast, user)) return
    const target = toast
    const taskId = String(target.id)
    if (busyItemId === taskId) return
    setActionError('')
    setBusyItemId(taskId)
    try {
      const updated = await preparationsApi.updateTaskStatus(taskId, false)
      updateItems('tasks', (items) => items.map((item) => item.id === target.id ? updated : item))
      setToast(null)
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Chưa hoàn tác được trạng thái công việc.')
    } finally {
      setBusyItemId((current) => current === taskId ? null : current)
    }
  }

  return (
    <div className="prep-page">
      <div className="prep-stage">
        <div className="prep-canvas">
          <AppHeader user={user} active="preparation" occasions={occasions} onNavigate={onNavigate} onLogout={onLogout} />
          <main className="prep-content">
            {!occasion && <p className="prep-empty">Chưa có dịp giỗ. Hãy cập nhật ngày giỗ trong hồ sơ gia phả.</p>}
            <div className="prep-title-row">
              <h1>Chuẩn bị lễ</h1>
              <label>
                Dịp giỗ
                <select
                  aria-label="Chọn dịp giỗ"
                  value={occasionKey}
                  onChange={(event) => { setOccasionDate(event.target.value); setToast(null); setDoneOpen(false) }}
                >
                  {sortedOccasions.map((item) => {
                    const date = new Date(`${item.date}T00:00:00`)
                    return (
                      <option value={item.id ?? item.date} key={item.id ?? item.date}>
                        {item.title} · {date.getDate()}/{date.getMonth() + 1}/{date.getFullYear()}
                      </option>
                    )
                  })}
                </select>
              </label>
            </div>

            {actionError && (
              <div className="prep-alert" role="alert">
                <span>{actionError}</span>
                <button type="button" aria-label="Đóng thông báo lỗi" onClick={() => setActionError('')}>×</button>
              </div>
            )}

            {loadingList && <p className="prep-status" role="status">Đang đồng bộ danh sách chuẩn bị…</p>}

            <div className="prep-tabs" role="tablist" aria-label="Danh mục chuẩn bị">
              <button role="tab" aria-selected={tab === 'tasks'} className={tab === 'tasks' ? 'is-active' : ''} type="button" onClick={() => setTab('tasks')}>
                Việc cần lo ({pendingTasks.length})
              </button>
              <button role="tab" aria-selected={tab === 'guests'} className={tab === 'guests' ? 'is-active' : ''} type="button" onClick={() => setTab('guests')}>
                Mời bà con ({households.length})
              </button>
            </div>

            {tab === 'tasks' ? (
              <section className="prep-panel">
                <div className="prep-panel-heading">
                  <h2>Còn {pendingTasks.length} việc</h2>
                  {isAdmin && (
                    <button type="button" disabled={!occasion} onClick={() => openModal('task')}>+ Thêm việc</button>
                  )}
                </div>
                {pendingTasks.length === 0 ? (
                  <p className="prep-empty">
                    {isAdmin ? 'Chưa có công việc nào đang chờ. Bấm "+ Thêm việc" để tạo mới.' : 'Chưa có công việc nào đang chờ.'}
                  </p>
                ) : (
                  <div className="prep-task-list">
                    {pendingTasks.map((task) => {
                      const canToggle = canToggleMemorialTask(task, user)
                      const busy = busyItemId === String(task.id)
                      const assigneeLabel = formatTaskAssignee(task, assignees, user.id)
                      const isMine = Boolean(task.assigned_to && task.assigned_to === user.id)
                      return (
                        <div className="prep-task-row" key={task.id}>
                          <button
                            type="button"
                            className="prep-task-check"
                            disabled={!canToggle || busy}
                            title={!canToggle ? `Công việc này được giao cho ${assigneeLabel}` : undefined}
                            onClick={() => void toggleTask(task)}
                            aria-label={`Đánh dấu hoàn thành ${task.title}`}
                          >
                            <i aria-hidden="true" />
                            <span>
                              <strong>{task.title}</strong>
                              <small>
                                {task.due ? `Hạn ${task.due} · ` : ''}
                                <span className={`prep-assignee-tag${isMine ? ' is-mine' : !canToggle ? ' is-other' : ''}`}>
                                  {assigneeLabel}
                                </span>
                                {!canToggle && ' (chỉ xem)'}
                              </small>
                            </span>
                          </button>
                          {isAdmin && (
                            <div className="prep-row-actions">
                              <button type="button" disabled={busy} onClick={() => openModal('edit-task', { task })}>Sửa</button>
                              <button type="button" disabled={busy} className="is-danger" onClick={() => void deleteTask(task)}>Xóa</button>
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}

                <button className="prep-done-toggle" type="button" aria-expanded={doneOpen} onClick={() => setDoneOpen(!doneOpen)}>
                  Đã xong · {doneTasks.length} <span>{doneOpen ? '⌄' : '›'}</span>
                </button>
                {doneOpen && (
                  <div className="prep-done-list">
                    {doneTasks.length === 0 ? (
                      <p className="prep-empty">Chưa có việc nào hoàn thành.</p>
                    ) : (
                      doneTasks.map((task) => {
                        const canToggle = canToggleMemorialTask(task, user)
                        const busy = busyItemId === String(task.id)
                        const assigneeLabel = formatTaskAssignee(task, assignees, user.id)
                        return (
                          <div className="prep-done-row" key={task.id}>
                            <button
                              type="button"
                              className="prep-done-check"
                              disabled={!canToggle || busy}
                              title={!canToggle ? `Công việc này được giao cho ${assigneeLabel}` : undefined}
                              onClick={() => void toggleTask(task)}
                              aria-label={`Bỏ đánh dấu hoàn thành ${task.title}`}
                            >
                              <i aria-hidden="true">✓</i>
                              <span>
                                {task.title}
                                {task.assigned_to && <small className="prep-done-assignee"> · {assigneeLabel}</small>}
                              </span>
                            </button>
                            {isAdmin && (
                              <div className="prep-row-actions">
                                <button type="button" disabled={busy} onClick={() => openModal('edit-task', { task })}>Sửa</button>
                                <button type="button" disabled={busy} className="is-danger" onClick={() => void deleteTask(task)}>Xóa</button>
                              </div>
                            )}
                          </div>
                        )
                      })
                    )}
                  </div>
                )}
              </section>
            ) : (
              <section className="prep-panel prep-guests">
                <div className="prep-panel-heading">
                  <h2>Còn {pendingHomes.length} nhà chưa mời</h2>
                  {isAdmin && (
                    <button type="button" disabled={!occasion} onClick={() => openModal('household')}>+ Thêm nhà</button>
                  )}
                </div>
                {pendingHomes.length === 0 ? (
                  <p className="prep-empty">Không có hộ nào đang chờ mời.</p>
                ) : (
                  <div className="prep-home-list">
                    {pendingHomes.map((household) => {
                      const busy = busyItemId === String(household.id)
                      return (
                        <div className="prep-home-row" key={household.id}>
                          <strong>{household.name}</strong>
                          {isAdmin && (
                            <div className="prep-row-actions">
                              <button type="button" disabled={busy} className="is-primary" onClick={() => openModal('invite', { household })}>Ghi đã mời</button>
                              <button type="button" disabled={busy} onClick={() => openModal('edit-household', { household })}>Sửa</button>
                              <button type="button" disabled={busy} className="is-danger" onClick={() => void deleteHousehold(household)}>Xóa</button>
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}

                <button className="prep-done-toggle" type="button" aria-expanded={invitedOpen} onClick={() => setInvitedOpen(!invitedOpen)}>
                  Đã mời · {invitedHomes.length} <span>{invitedOpen ? '⌄' : '›'}</span>
                </button>
                {invitedOpen && (
                  <div className="prep-invited-list">
                    {invitedHomes.length === 0 ? (
                      <p className="prep-empty">Chưa có hộ nào được ghi nhận đã mời.</p>
                    ) : (
                      invitedHomes.map((household) => {
                        const busy = busyItemId === String(household.id)
                        return (
                          <div className="prep-invited-row" key={household.id}>
                            <strong>{household.name}</strong>
                            <span className="prep-invited-status">
                              {household.response || 'Chưa trả lời'}
                              {household.people ? ` · ${household.people} người` : ''}
                            </span>
                            {isAdmin && (
                              <div className="prep-row-actions">
                                <button type="button" disabled={busy} onClick={() => openModal('feedback', { household })}>
                                  {household.response ? 'Sửa phản hồi' : 'Ghi phản hồi'}
                                </button>
                                <button type="button" disabled={busy} onClick={() => openModal('edit-household', { household })}>Sửa tên</button>
                                <button type="button" disabled={busy} className="is-danger" onClick={() => void deleteHousehold(household)}>Xóa</button>
                              </div>
                            )}
                          </div>
                        )
                      })
                    )}
                  </div>
                )}
              </section>
            )}
          </main>

          {toast && (
            <div className="prep-toast" role="status">
              <span>Đã hoàn thành <strong>{toast.title}</strong></span>
              <div className="prep-toast__actions">
                <button type="button" disabled={busyItemId === String(toast.id)} onClick={() => void undoTask()}>Hoàn tác</button>
                <button type="button" aria-label="Đóng thông báo" onClick={() => setToast(null)}>×</button>
              </div>
            </div>
          )}
          {modal && (
            <PreparationModal
              modal={modal}
              draft={draft}
              assignees={assignees}
              error={modalError}
              saving={modalSaving}
              setDraft={setDraft}
              setError={setModalError}
              onClose={() => setModal(null)}
              onSave={() => void saveModal()}
            />
          )}
        </div>
      </div>
    </div>
  )
}
