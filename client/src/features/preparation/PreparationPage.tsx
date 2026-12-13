import { useEffect, useMemo, useState } from 'react'
import type { Dispatch, SetStateAction } from 'react'
import AppHeader from '../../components/AppHeader'
import type { AuthUser } from '../../lib/api'
import { splitByStatus } from '../../data/preparation'
import type { Household, MemorialEvent, MemorialTask, Navigate, UpdateOccasion } from '../../types/app'

type ModalType = 'task' | 'edit-task' | 'household' | 'edit-household' | 'invite' | 'feedback'

interface PreparationModalState {
  type: ModalType
  task?: MemorialTask
  household?: Household
}

interface PreparationDraft {
  title?: string
  due?: string
  name?: string
  response?: string
  people?: string | number
}

interface PreparationModalProps {
  modal: PreparationModalState
  draft: PreparationDraft
  error: string
  setDraft: Dispatch<SetStateAction<PreparationDraft>>
  setError: (msg: string) => void
  onClose: () => void
  onSave: () => void
}

function PreparationModal({ modal, draft, error, setDraft, setError, onClose, onSave }: PreparationModalProps) {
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
      onKeyDown={(event) => { if (event.key === 'Escape') onClose() }}
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <form className="prep-modal" noValidate onSubmit={(event) => { event.preventDefault(); onSave() }}>
        <h2 id="prep-modal-title">{title}</h2>
        {isTask && (
          <>
            <label>
              Tên việc
              <input
                autoFocus
                value={draft.title ?? ''}
                onChange={(event) => { setError(''); setDraft({ ...draft, title: event.target.value }) }}
                placeholder="Ví dụ: Đặt bánh tét, mua hoa huệ"
                maxLength={120}
              />
            </label>
            <label>
              Hạn làm (không bắt buộc)
              <input
                value={draft.due ?? ''}
                onChange={(event) => { setError(''); setDraft({ ...draft, due: event.target.value }) }}
                placeholder="12/12/2026"
                maxLength={30}
              />
            </label>
          </>
        )}
        {isHousehold && (
          <label>
            Tên hộ gia đình
            <input
              autoFocus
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
                value={draft.response ?? 'Chưa trả lời'}
                onChange={(event) => { setError(''); setDraft({ ...draft, response: event.target.value }) }}
              >
                <option>Chưa trả lời</option>
                <option>Có về</option>
                <option>Không về</option>
              </select>
            </label>
            {modal.type === 'feedback' && draft.response === 'Có về' && (
              <label>
                Số người tham dự
                <input
                  type="number"
                  min="1"
                  max="50"
                  value={draft.people ?? ''}
                  onChange={(event) => { setError(''); setDraft({ ...draft, people: event.target.value }) }}
                />
              </label>
            )}
          </>
        )}
        {error && <p className="prep-modal__error" role="alert">{error}</p>}
        <div className="prep-modal__actions">
          <button type="button" onClick={onClose}>Hủy</button>
          <button type="submit">Lưu</button>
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
  const [tab, setTab] = useState<'tasks' | 'guests'>('tasks')
  const [doneOpen, setDoneOpen] = useState(false)
  const [invitedOpen, setInvitedOpen] = useState(true)
  const [modal, setModal] = useState<PreparationModalState | null>(null)
  const [draft, setDraft] = useState<PreparationDraft>({})
  const [modalError, setModalError] = useState('')
  const [toast, setToast] = useState<MemorialTask | null>(null)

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
  const tasks = occasion?.tasks ?? []
  const households = occasion?.households ?? []
  const [pendingTasks, doneTasks] = splitByStatus(tasks)
  const [pendingHomes, invitedHomes] = splitByStatus(households, 'invited')

  const openModal = (type: ModalType, target?: { task?: MemorialTask; household?: Household }) => {
    setModalError('')
    setModal({ type, task: target?.task, household: target?.household })
    if (type === 'task') setDraft({ title: '', due: '' })
    else if (type === 'edit-task') setDraft({ title: target?.task?.title ?? '', due: target?.task?.due ?? '' })
    else if (type === 'household') setDraft({ name: '' })
    else if (type === 'edit-household') setDraft({ name: target?.household?.name ?? '' })
    else setDraft({ response: target?.household?.response || 'Chưa trả lời', people: target?.household?.people || 1 })
  }

  const updateItems = <K extends 'tasks' | 'households'>(key: K, updater: (items: MemorialEvent[K]) => MemorialEvent[K]) => {
    if (!occasion) return
    onUpdateOccasion(occasion.id ?? occasion.date, (item) => ({ ...item, [key]: updater(item[key]) }))
  }

  const saveModal = () => {
    if (!modal) return
    if (modal.type === 'task' || modal.type === 'edit-task') {
      const title = (draft.title ?? '').trim()
      const due = (draft.due ?? '').trim()
      if (!title) {
        setModalError('Vui lòng nhập tên công việc.')
        return
      }
      if (modal.type === 'task') {
        updateItems('tasks', (items) => [...items, { id: Date.now(), title, due, done: false }])
      } else if (modal.task) {
        updateItems('tasks', (items) => items.map((item) => item.id === modal.task!.id ? { ...item, title, due } : item))
      }
    }
    if (modal.type === 'household' || modal.type === 'edit-household') {
      const name = (draft.name ?? '').trim()
      if (!name) {
        setModalError('Vui lòng nhập tên hộ gia đình.')
        return
      }
      if (modal.type === 'household') {
        updateItems('households', (items) => [...items, { id: Date.now(), name, invited: false, response: '', people: '' }])
      } else if (modal.household) {
        updateItems('households', (items) => items.map((item) => item.id === modal.household!.id ? { ...item, name } : item))
      }
    }
    if ((modal.type === 'invite' || modal.type === 'feedback') && modal.household) {
      if (modal.type === 'feedback' && draft.response === 'Có về') {
        const count = Number(draft.people)
        if (!Number.isInteger(count) || count < 1) {
          setModalError('Số người tham dự phải lớn hơn hoặc bằng 1.')
          return
        }
      }
      updateItems('households', (items) =>
        items.map((item) =>
          item.id === modal.household!.id
            ? {
                ...item,
                invited: true,
                response: draft.response === 'Chưa trả lời' ? '' : (draft.response ?? ''),
                people: draft.response === 'Có về' ? Number(draft.people || 1) : '',
              }
            : item,
        ),
      )
    }
    setModal(null)
  }

  const toggleTask = (task: MemorialTask) => {
    const nextDone = !task.done
    updateItems('tasks', (items) => items.map((item) => item.id === task.id ? { ...item, done: nextDone } : item))
    if (nextDone) {
      setDoneOpen(true)
      setToast(task)
    }
  }

  const deleteTask = (task: MemorialTask) => {
    if (!window.confirm(`Xóa công việc "${task.title}"?`)) return
    updateItems('tasks', (items) => items.filter((item) => item.id !== task.id))
    if (toast?.id === task.id) setToast(null)
  }

  const deleteHousehold = (household: Household) => {
    if (!window.confirm(`Xóa "${household.name}" khỏi danh sách khách mời?`)) return
    updateItems('households', (items) => items.filter((item) => item.id !== household.id))
  }

  const undoTask = () => {
    if (!toast) return
    updateItems('tasks', (items) => items.map((item) => item.id === toast.id ? { ...item, done: false } : item))
    setToast(null)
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
                  value={occasion?.id ?? occasion?.date ?? ''}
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
                  <button type="button" disabled={!occasion} onClick={() => openModal('task')}>+ Thêm việc</button>
                </div>
                {pendingTasks.length === 0 ? (
                  <p className="prep-empty">Chưa có công việc nào đang chờ. Bấm "+ Thêm việc" để tạo mới.</p>
                ) : (
                  <div className="prep-task-list">
                    {pendingTasks.map((task) => (
                      <div className="prep-task-row" key={task.id}>
                        <button type="button" className="prep-task-check" onClick={() => toggleTask(task)} aria-label={`Đánh dấu hoàn thành ${task.title}`}>
                          <i aria-hidden="true" />
                          <span>
                            <strong>{task.title}</strong>
                            {task.due && <small>Hạn {task.due}</small>}
                          </span>
                        </button>
                        <div className="prep-row-actions">
                          <button type="button" onClick={() => openModal('edit-task', { task })}>Sửa</button>
                          <button type="button" className="is-danger" onClick={() => deleteTask(task)}>Xóa</button>
                        </div>
                      </div>
                    ))}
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
                      doneTasks.map((task) => (
                        <div className="prep-done-row" key={task.id}>
                          <button type="button" className="prep-done-check" onClick={() => toggleTask(task)} aria-label={`Bỏ đánh dấu hoàn thành ${task.title}`}>
                            <i aria-hidden="true">✓</i>
                            <span>{task.title}</span>
                          </button>
                          <div className="prep-row-actions">
                            <button type="button" onClick={() => openModal('edit-task', { task })}>Sửa</button>
                            <button type="button" className="is-danger" onClick={() => deleteTask(task)}>Xóa</button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </section>
            ) : (
              <section className="prep-panel prep-guests">
                <div className="prep-panel-heading">
                  <h2>Còn {pendingHomes.length} nhà chưa mời</h2>
                  <button type="button" disabled={!occasion} onClick={() => openModal('household')}>+ Thêm nhà</button>
                </div>
                {pendingHomes.length === 0 ? (
                  <p className="prep-empty">Không có hộ nào đang chờ mời.</p>
                ) : (
                  <div className="prep-home-list">
                    {pendingHomes.map((household) => (
                      <div className="prep-home-row" key={household.id}>
                        <strong>{household.name}</strong>
                        <div className="prep-row-actions">
                          <button type="button" className="is-primary" onClick={() => openModal('invite', { household })}>Ghi đã mời</button>
                          <button type="button" onClick={() => openModal('edit-household', { household })}>Sửa</button>
                          <button type="button" className="is-danger" onClick={() => deleteHousehold(household)}>Xóa</button>
                        </div>
                      </div>
                    ))}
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
                      invitedHomes.map((household) => (
                        <div className="prep-invited-row" key={household.id}>
                          <strong>{household.name}</strong>
                          <span className="prep-invited-status">
                            {household.response || 'Chưa trả lời'}
                            {household.people ? ` · ${household.people} người` : ''}
                          </span>
                          <div className="prep-row-actions">
                            <button type="button" onClick={() => openModal('feedback', { household })}>
                              {household.response ? 'Sửa phản hồi' : 'Ghi phản hồi'}
                            </button>
                            <button type="button" onClick={() => openModal('edit-household', { household })}>Sửa tên</button>
                            <button type="button" className="is-danger" onClick={() => deleteHousehold(household)}>Xóa</button>
                          </div>
                        </div>
                      ))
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
                <button type="button" onClick={undoTask}>Hoàn tác</button>
                <button type="button" aria-label="Đóng thông báo" onClick={() => setToast(null)}>×</button>
              </div>
            </div>
          )}
          {modal && (
            <PreparationModal
              modal={modal}
              draft={draft}
              error={modalError}
              setDraft={setDraft}
              setError={setModalError}
              onClose={() => setModal(null)}
              onSave={saveModal}
            />
          )}
        </div>
      </div>
    </div>
  )
}
