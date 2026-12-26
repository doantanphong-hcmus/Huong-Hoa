import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { V2ApiError } from '../../lib/v2Api'
import {
  financeApi,
  financeDate,
  financeMethods,
  financeMoney,
  financeTime,
  type FinanceDetail,
  type FinanceEntry,
  type FinanceHistory,
  type FinanceInput,
  type FinanceList,
  type FinanceReceipt,
  type FinanceType,
  type PaymentMethod,
} from './financeApi'
import '../../styles/finance.css'

function FinanceDialog({
  title,
  onClose,
  busy = false,
  drawer = false,
  children,
}: {
  title: string
  onClose: () => void
  busy?: boolean
  drawer?: boolean
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const dialog = ref.current,
      previous = document.activeElement
    dialog?.showModal()
    return () => {
      dialog?.close()
      if (previous instanceof HTMLElement && previous.isConnected)
        previous.focus()
    }
  }, [])
  return (
    <dialog
      ref={ref}
      className={`finance-dialog${drawer ? ' finance-dialog--drawer' : ''}`}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) onClose()
      }}
    >
      <header>
        <h2 id={id}>{title}</h2>
        <button
          type="button"
          className="finance-close"
          aria-label="Đóng"
          disabled={busy}
          onClick={onClose}
        >
          ×
        </button>
      </header>
      {children}
    </dialog>
  )
}

function HistoryItem({
  item,
  onReceipt,
}: {
  item: FinanceHistory
  onReceipt: (path: string) => void
}) {
  const before = item.before_data,
    after = item.after_data
  const labels: Partial<Record<keyof FinanceEntry, string>> = {
    title: 'Nội dung',
    amount_vnd: 'Số tiền',
    actor_name: 'Người đóng góp / chi',
    payment_method: 'Hình thức',
    occurred_at: 'Ngày nhận / chi',
    note: 'Ghi chú',
    in_kind_description: 'Hiện vật',
  }
  const value = (key: keyof FinanceEntry, entry: FinanceEntry) =>
    key === 'amount_vnd'
      ? entry.amount_vnd === null
        ? 'Không tính tiền'
        : financeMoney(entry.amount_vnd)
      : key === 'payment_method'
        ? financeMethods[entry.payment_method]
        : key === 'occurred_at'
          ? financeDate(entry.occurred_at)
          : String(entry[key] || 'Trống')
  return (
    <li>
      <strong>
        {after.changed_by_name || 'Người ghi sổ'} ·{' '}
        {item.action === 'finance_created'
          ? 'Ghi nhận'
          : item.action === 'finance_updated'
            ? 'Chỉnh sửa'
            : 'Hủy ghi nhận'}
      </strong>
      <time dateTime={item.created_at}>
        {financeTime(item.created_at)} · giờ Việt Nam
      </time>
      {after.change_reason && <p>Lý do: {after.change_reason}</p>}
      {before && item.action === 'finance_updated' && (
        <ul className="finance-changes">
          {(Object.keys(labels) as (keyof FinanceEntry)[])
            .filter((key) => before[key] !== after[key])
            .map((key) => (
              <li key={key}>
                <span>{labels[key]}</span>
                <del>{value(key, before)}</del>
                <span aria-label="thành"> → </span>
                <ins>{value(key, after)}</ins>
              </li>
            ))}
          {before.receipt_path !== after.receipt_path && (
            <li>Chứng từ đã thay đổi.</li>
          )}
        </ul>
      )}
      <div className="finance-history-receipts">
        {before?.receipt_path && before.receipt_path !== after.receipt_path && (
          <button type="button" onClick={() => onReceipt(before.receipt_path!)}>
            Xem chứng từ trước sửa
          </button>
        )}
        {after.receipt_path && (
          <button type="button" onClick={() => onReceipt(after.receipt_path!)}>
            Xem chứng từ tại thời điểm này
          </button>
        )}
      </div>
    </li>
  )
}

function FinanceForm({
  type,
  entry,
  eventTitle,
  recorder,
  onSave,
  onClose,
}: {
  type: FinanceType
  entry?: FinanceEntry
  eventTitle: string
  recorder: string
  onSave: (body: FinanceInput) => Promise<void>
  onClose: () => void
}) {
  const [title, setTitle] = useState(entry?.title ?? ''),
    [actor, setActor] = useState(entry?.actor_name ?? '')
  const [amount, setAmount] = useState(entry?.amount_vnd ?? ''),
    [method, setMethod] = useState<PaymentMethod>(
      entry?.payment_method ?? 'cash',
    )
  const [inKind, setInKind] = useState(entry?.in_kind_description ?? '')
  const [date, setDate] = useState(
    entry?.occurred_at ??
      new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10),
  )
  const [note, setNote] = useState(entry?.note ?? ''),
    [reason, setReason] = useState('')
  const [receipt, setReceipt] = useState<FinanceReceipt | null | undefined>()
  const [reading, setReading] = useState(false),
    [busy, setBusy] = useState(false)
  const [error, setError] = useState(''),
    [errorField, setErrorField] = useState(''),
    [conflict, setConflict] = useState(false)
  const form = useRef<HTMLFormElement>(null),
    requestId = useRef(crypto.randomUUID()),
    sending = useRef(false),
    alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])
  const contribution = type === 'contribution'
  const fieldError = (field: string) => ({
    'aria-invalid': errorField === field || undefined,
    'aria-describedby': errorField === field ? 'finance-form-error' : undefined,
  })
  const changed = () => {
    setError('')
    setErrorField('')
  }
  useEffect(() => {
    if (!busy && error)
      form.current
        ?.querySelector<HTMLElement>(
          errorField ? `[name="${errorField}"]` : '[role="alert"]',
        )
        ?.focus()
  }, [busy, error, errorField])
  const upload = async (file?: File) => {
    if (!file) return
    if (
      !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
      file.size > 5 * 1024 * 1024
    ) {
      setError('Chọn ảnh JPG, PNG hoặc WEBP không quá 5MB.')
      setErrorField('receipt')
      return
    }
    setReading(true)
    changed()
    try {
      const data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result))
        reader.onerror = () => reject(new Error('Không đọc được ảnh.'))
        reader.readAsDataURL(file)
      })
      if (alive.current) setReceipt({ name: file.name, data_url: data })
    } catch {
      if (alive.current) setError('Không đọc được ảnh. Vui lòng chọn lại.')
    } finally {
      if (alive.current) setReading(false)
    }
  }
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (sending.current || reading || conflict) return
    changed()
    sending.current = true
    setBusy(true)
    try {
      if (
        method !== 'in_kind' &&
        (!/^[1-9]\d*$/.test(amount) || BigInt(amount) > 9007199254740991n)
      )
        throw new V2ApiError(
          'Nhập số tiền nguyên dương hợp lệ.',
          400,
          'INVALID_FIELD',
          'amount_vnd',
        )
      await onSave({
        entry_type: type,
        title: title.trim(),
        actor_name: actor.trim(),
        amount_vnd: method === 'in_kind' ? null : amount,
        payment_method: method,
        in_kind_description: method === 'in_kind' ? inKind.trim() : null,
        occurred_at: date,
        note: note.trim(),
        receipt,
        ...(entry
          ? { version: entry.version, reason: reason.trim() }
          : { request_id: requestId.current }),
      })
    } catch (err) {
      if (!alive.current) return
      setError(
        err instanceof Error
          ? err.message
          : 'Chưa lưu được. Nội dung của bạn vẫn được giữ lại.',
      )
      const field = err instanceof V2ApiError ? err.field : undefined
      setErrorField(field ?? '')
      if (
        err instanceof V2ApiError &&
        ['STALE_VERSION', 'FINANCE_VOIDED'].includes(err.code ?? '')
      )
        setConflict(true)
      form.current
        ?.querySelector<HTMLElement>(
          field ? `[name="${field}"]` : '[role="alert"]',
        )
        ?.focus()
    } finally {
      sending.current = false
      if (alive.current) setBusy(false)
    }
  }
  return (
    <FinanceDialog
      title={
        entry
          ? 'Chỉnh sửa giao dịch'
          : contribution
            ? 'Ghi đóng góp'
            : 'Ghi khoản chi'
      }
      onClose={onClose}
      busy={busy || reading}
    >
      <p className="finance-dialog-subtitle">{eventTitle}</p>
      <form
        ref={form}
        onSubmit={(e) => void submit(e)}
        className="finance-form"
      >
        <fieldset disabled={busy || reading}>
          <label>
            Nội dung *
            <input
              name="title"
              required
              maxLength={160}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                contribution
                  ? 'Ví dụ: Nhà cô Ba hùn giỗ'
                  : 'Ví dụ: Mua hoa và trái cây'
              }
              {...fieldError('title')}
            />
          </label>
          <label>
            {contribution ? 'Người / hộ đóng góp' : 'Người chi'} *
            <input
              name="actor_name"
              required
              maxLength={120}
              value={actor}
              onChange={(e) => setActor(e.target.value)}
              placeholder="Có thể nhập người chưa có tài khoản"
              {...fieldError('actor_name')}
            />
          </label>
          <div className="finance-form-pair">
            <label>
              Hình thức
              <select
                name="payment_method"
                value={method}
                onChange={(e) => setMethod(e.target.value as PaymentMethod)}
              >
                <option value="cash">Tiền mặt</option>
                <option value="bank_transfer">Chuyển khoản</option>
                {contribution && <option value="in_kind">Hiện vật</option>}
              </select>
            </label>
            <label>
              Ngày {contribution ? 'nhận' : 'chi'} *
              <input
                name="occurred_at"
                required
                type="date"
                max={new Date(Date.now() + 7 * 3600000)
                  .toISOString()
                  .slice(0, 10)}
                value={date}
                onChange={(e) => setDate(e.target.value)}
                {...fieldError('occurred_at')}
              />
            </label>
          </div>
          {method === 'in_kind' ? (
            <label>
              Đã nhận hiện vật gì? *
              <input
                name="in_kind_description"
                required
                maxLength={500}
                value={inKind}
                onChange={(e) => setInKind(e.target.value)}
                placeholder="Ví dụ: 5 kg gạo, 2 giỏ trái cây"
                {...fieldError('in_kind_description')}
              />
              <small>Được ghi nhận riêng, không cộng vào tổng tiền.</small>
            </label>
          ) : (
            <label>
              Số tiền đã {contribution ? 'nhận' : 'chi'} (VND) *
              <input
                name="amount_vnd"
                required
                inputMode="numeric"
                value={amount ? BigInt(amount).toLocaleString('vi-VN') : ''}
                onChange={(e) =>
                  setAmount(
                    e.target.value
                      .replace(/\D/g, '')
                      .replace(/^0+/, '')
                      .slice(0, 16),
                  )
                }
                placeholder="0"
                {...fieldError('amount_vnd')}
              />
              <small>
                {amount
                  ? financeMoney(amount)
                  : 'Chỉ ghi khoản đã thực nhận / thực chi.'}
              </small>
            </label>
          )}
          <label>
            Ghi chú
            <textarea
              name="note"
              maxLength={2000}
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </label>
          <div className="finance-upload">
            <label>
              Ảnh chứng từ · không bắt buộc
              <input
                name="receipt"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => {
                  void upload(e.target.files?.[0])
                  e.target.value = ''
                }}
                {...fieldError('receipt')}
              />
            </label>
            <small>
              Một ảnh JPG, PNG hoặc WEBP, tối đa 5MB. Thành viên gia đình xem
              được.
            </small>
            {reading && <p role="status">Đang đọc ảnh…</p>}
            {receipt && (
              <div className="finance-upload-preview">
                <img src={receipt.data_url} alt="Ảnh chứng từ vừa chọn" />
                <span>{receipt.name}</span>
              </div>
            )}
            {(receipt || (entry?.receipt_path && receipt !== null)) && (
              <button
                type="button"
                className="finance-text-button"
                onClick={() => setReceipt(null)}
              >
                Bỏ chứng từ khỏi phiên bản này
              </button>
            )}
            {receipt === undefined && entry?.receipt_path && (
              <small>Chứng từ hiện tại được giữ nếu không chọn ảnh khác.</small>
            )}
          </div>
          {entry && (
            <label>
              Lý do chỉnh sửa *
              <textarea
                name="reason"
                required
                minLength={3}
                maxLength={500}
                rows={2}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                {...fieldError('reason')}
              />
              <small>Nội dung trước và sau sửa được giữ trong lịch sử.</small>
            </label>
          )}
        </fieldset>
        <p className="finance-recorder">
          Người {entry ? 'chỉnh sửa' : 'ghi sổ'}: <strong>{recorder}</strong>
        </p>
        {error && (
          <p
            id="finance-form-error"
            className="finance-error"
            role="alert"
            tabIndex={-1}
          >
            {error}
          </p>
        )}
        {conflict && (
          <p>
            Đóng form và mở lại chi tiết để lấy phiên bản mới nhất. Nội dung
            trên chưa được lưu.
          </p>
        )}
        <footer>
          <button
            type="button"
            className="prep-btn-secondary"
            disabled={busy || reading}
            onClick={onClose}
          >
            {conflict ? 'Đóng và tải lại' : 'Hủy'}
          </button>
          <button
            type="submit"
            className="prep-btn-primary"
            disabled={busy || reading || conflict}
          >
            {busy
              ? 'Đang lưu…'
              : entry
                ? 'Lưu chỉnh sửa'
                : contribution
                  ? 'Lưu đóng góp'
                  : 'Lưu khoản chi'}
          </button>
        </footer>
      </form>
    </FinanceDialog>
  )
}

export default function FinanceTab({
  familyId,
  eventId,
  eventTitle,
  recorder,
  enabled,
  onUpgrade,
}: {
  familyId: string
  eventId: string
  eventTitle: string
  recorder: string
  enabled: boolean
  onUpgrade: () => void
}) {
  const api = useMemo(() => financeApi(familyId, eventId), [familyId, eventId])
  const [data, setData] = useState<FinanceList | null>(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState('')
  const [search, setSearch] = useState(''),
    [query, setQuery] = useState(''),
    [type, setType] = useState('all'),
    [status, setStatus] = useState('active')
  const [page, setPage] = useState(1),
    [revision, setRevision] = useState(0)
  const [selectedId, setSelectedId] = useState<string | null>(null),
    [detail, setDetail] = useState<FinanceDetail | null>(null),
    [detailError, setDetailError] = useState('')
  const [form, setForm] = useState<{
    type: FinanceType
    entry?: FinanceEntry
  } | null>(null)
  const [voiding, setVoiding] = useState(false),
    [voidReason, setVoidReason] = useState(''),
    [voidBusy, setVoidBusy] = useState(false),
    [voidError, setVoidError] = useState('')
  const [receipt, setReceipt] = useState<FinanceReceipt | null>(null),
    [receiptBusy, setReceiptBusy] = useState(false),
    [receiptError, setReceiptError] = useState(''),
    [notice, setNotice] = useState('')
  const alive = useRef(true),
    voidLock = useRef(false),
    receiptRequest = useRef(0)
  const invalidateReceipts = useCallback(() => {
    receiptRequest.current++
  }, [])
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
      invalidateReceipts()
    }
  }, [invalidateReceipts])
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQuery(search.trim())
      setPage(1)
    }, 250)
    return () => window.clearTimeout(timer)
  }, [search])
  const refresh = useCallback(() => setRevision((value) => value + 1), [])
  useEffect(() => {
    if (!enabled) return
    let active = true
    setLoading(true)
    setError('')
    void api
      .list(new URLSearchParams({ type, status, q: query, page: String(page) }))
      .then((result) => {
        if (!active) return
        if (page > 1 && (page - 1) * result.limit >= result.total) {
          setPage(Math.max(1, Math.ceil(result.total / result.limit)))
          return
        }
        setData(result)
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Chưa tải được sổ.')
          setData(null)
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [api, enabled, type, status, page, query, revision])
  useEffect(() => {
    invalidateReceipts()
    if (!selectedId) return
    let active = true
    setDetail(null)
    setDetailError('')
    setReceipt(null)
    setReceiptError('')
    setReceiptBusy(false)
    void api
      .detail(selectedId)
      .then((value) => {
        if (active) setDetail(value)
      })
      .catch((err) => {
        if (active)
          setDetailError(
            err instanceof Error ? err.message : 'Chưa tải được chi tiết.',
          )
      })
    return () => {
      active = false
      invalidateReceipts()
    }
  }, [api, selectedId, revision, invalidateReceipts])
  const showReceipt = async (path: string) => {
    if (!selectedId || receiptBusy) return
    const request = ++receiptRequest.current
    setReceiptBusy(true)
    setReceiptError('')
    try {
      const result = await api.receipt(selectedId, path)
      if (alive.current && request === receiptRequest.current)
        setReceipt(result)
    } catch (err) {
      if (alive.current && request === receiptRequest.current)
        setReceiptError(
          err instanceof Error ? err.message : 'Chưa tải được ảnh.',
        )
    } finally {
      if (alive.current && request === receiptRequest.current)
        setReceiptBusy(false)
    }
  }
  const save = async (body: FinanceInput) => {
    await api.save(body, form?.entry?.id)
    if (!alive.current) return
    setForm(null)
    setNotice(
      form?.entry ? 'Đã lưu chỉnh sửa và lịch sử.' : 'Đã ghi giao dịch vào sổ.',
    )
    refresh()
  }
  const cancelEntry = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!detail || voidLock.current) return
    voidLock.current = true
    setVoidBusy(true)
    setVoidError('')
    try {
      await api.void(detail.entry.id, detail.entry.version, voidReason.trim())
      if (alive.current) {
        setVoiding(false)
        setNotice('Đã hủy ghi nhận. Khoản này không còn được tính vào tổng.')
        refresh()
      }
    } catch (err) {
      if (alive.current)
        setVoidError(
          err instanceof Error ? err.message : 'Chưa hủy được giao dịch.',
        )
    } finally {
      voidLock.current = false
      if (alive.current) setVoidBusy(false)
    }
  }
  if (!enabled)
    return (
      <section className="finance-locked">
        <h2>Sổ thu chi của gia đình</h2>
        <p>
          Theo dõi đóng góp, chi phí và lịch sử ghi nhận minh bạch trong từng
          dịp giỗ. Gói hiện tại chưa có tính năng này.
        </p>
        <button type="button" className="prep-btn-primary" onClick={onUpgrade}>
          Xem gói dịch vụ
        </button>
      </section>
    )
  const summary = data?.summary,
    entry = detail?.entry
  return (
    <section
      className="finance-panel"
      aria-labelledby="finance-title"
      aria-busy={loading}
    >
      <div className="finance-heading">
        <div>
          <p className="finance-eyebrow">CÙNG GÓP MỘT TẤM LÒNG</p>
          <h2 id="finance-title">Sổ thu chi</h2>
        </div>
      </div>
      {notice && (
        <p className="finance-notice" role="status">
          ✓ {notice}
          <button
            type="button"
            onClick={() => setNotice('')}
            aria-label="Đóng thông báo"
          >
            ×
          </button>
        </p>
      )}
      {error ? (
        <div className="finance-error" role="alert">
          <p>Chưa tải được sổ thu chi. {error}</p>
          <button
            type="button"
            className="prep-btn-secondary"
            onClick={refresh}
          >
            Thử lại
          </button>
        </div>
      ) : (
        <div className="finance-summary" aria-label="Tổng thu chi cả dịp giỗ">
          <div>
            <span>Đã nhận</span>
            <strong>
              {summary ? financeMoney(summary.total_contribution) : '—'}
            </strong>
            <small>
              {summary
                ? `${summary.contribution_count} khoản đóng góp${summary.in_kind_count ? ` · ${summary.in_kind_count} khoản hiện vật` : ''}`
                : 'Đang tải sổ…'}
            </small>
          </div>
          <div>
            <span>Đã chi</span>
            <strong>
              {summary ? financeMoney(summary.total_expense) : '—'}
            </strong>
            <small>
              {summary ? `${summary.expense_count} khoản chi` : 'Đang tải sổ…'}
            </small>
          </div>
          <div
            className={`finance-balance${summary && BigInt(summary.balance) < 0 ? ' is-short' : ''}`}
          >
            <span>
              {summary && BigInt(summary.balance) < 0
                ? 'Còn thiếu theo sổ'
                : 'Còn dư theo sổ'}
            </span>
            <strong>
              {summary
                ? financeMoney(
                    BigInt(summary.balance) < 0
                      ? (-BigInt(summary.balance)).toString()
                      : summary.balance,
                  )
                : '—'}
            </strong>
            <small>Đã nhận − Đã chi · không tính hiện vật</small>
          </div>
        </div>
      )}
      <div className="finance-tools">
        {data?.can_write && (
          <div>
            <button
              type="button"
              className="prep-btn-secondary"
              onClick={() => setForm({ type: 'expense' })}
            >
              − Ghi khoản chi
            </button>
            <button
              type="button"
              className="prep-btn-primary"
              onClick={() => setForm({ type: 'contribution' })}
            >
              + Ghi đóng góp
            </button>
          </div>
        )}
      </div>
      <div className="finance-filters">
        <div role="group" aria-label="Loại giao dịch">
          {[
            ['all', 'Tất cả'],
            ['contribution', 'Đóng góp'],
            ['expense', 'Khoản chi'],
          ].map(([key, label]) => (
            <button
              type="button"
              key={key}
              aria-pressed={type === key}
              className={type === key ? 'is-active' : ''}
              onClick={() => {
                setType(key)
                setPage(1)
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <label className="finance-search">
          <span className="finance-sr-only">
            Tìm nội dung, người đóng góp hoặc người ghi
          </span>
          <input
            type="search"
            maxLength={160}
            placeholder="Tìm nội dung, tên người…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <label className="finance-status">
          <span className="finance-sr-only">Trạng thái giao dịch</span>
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value)
              setPage(1)
            }}
          >
            <option value="active">Đang ghi nhận</option>
            <option value="voided">
              Đã hủy{summary ? ` (${summary.voided_count})` : ''}
            </option>
            <option value="all">Gồm cả khoản đã hủy</option>
          </select>
        </label>
      </div>
      {loading && (
        <p role="status" className="finance-loading">
          Đang cập nhật sổ thu chi…
        </p>
      )}
      {!loading && !error && data && (
        <>
          {data.entries.length === 0 ? (
            <div className="finance-empty">
              <span aria-hidden="true">✧</span>
              <h3>
                {search || type !== 'all' || status !== 'active'
                  ? 'Không có khoản nào khớp bộ lọc'
                  : 'Cuốn sổ đang chờ khoản ghi đầu tiên'}
              </h3>
              <p>
                {search || type !== 'all' || status !== 'active'
                  ? 'Thử đổi bộ lọc hoặc từ khóa tìm kiếm.'
                  : data.can_write
                    ? 'Ghi đóng góp khi đã nhận, ghi khoản chi khi đã thanh toán. Cả gia đình sẽ cùng xem tại đây.'
                    : 'Các khoản đóng góp và chi phí sẽ xuất hiện khi người quản lý ghi vào sổ.'}
              </p>
            </div>
          ) : (
            <div className="finance-list">
              <div className="finance-list-head">
                <span>Ngày</span>
                <span>Nội dung ghi nhận</span>
                <span>Số tiền / hiện vật</span>
              </div>
              {data.entries.map((item) => (
                <button
                  type="button"
                  className={`finance-row${item.voided_at ? ' is-voided' : ''}`}
                  key={item.id}
                  onClick={() => setSelectedId(item.id)}
                  aria-label={`Xem ${item.title}, ${item.voided_at ? 'đã hủy, ' : ''}${item.amount_vnd && item.payment_method !== 'in_kind' ? financeMoney(item.amount_vnd) : item.in_kind_description}`}
                >
                  <time dateTime={item.occurred_at}>
                    {financeDate(item.occurred_at)}
                  </time>
                  <span className="finance-row-copy">
                    <strong>
                      {item.voided_at && <em>Đã hủy</em>}
                      {item.title}
                    </strong>
                    <span>
                      {item.entry_type === 'contribution'
                        ? 'Đóng góp'
                        : 'Người chi'}
                      : {item.actor_name} ·{' '}
                      {financeMethods[item.payment_method]}
                    </span>
                    <small>
                      Ghi bởi {item.recorded_by_name || 'Chưa rõ người ghi'} ·{' '}
                      {financeTime(item.created_at)}
                      {item.version > 1 ? ' · Có lịch sử thay đổi' : ''}
                    </small>
                  </span>
                  <span className="finance-row-amount">
                    <strong>
                      {item.payment_method === 'in_kind'
                        ? item.in_kind_description
                        : `${item.entry_type === 'contribution' ? '+' : '−'} ${financeMoney(item.amount_vnd)}`}
                    </strong>
                    <small>
                      {item.payment_method === 'in_kind'
                        ? 'Hiện vật · không tính tiền'
                        : item.receipt_path
                          ? '▧ Có chứng từ'
                          : 'Chưa có chứng từ'}
                    </small>
                  </span>
                  <span className="finance-chevron" aria-hidden="true">
                    ›
                  </span>
                </button>
              ))}
            </div>
          )}
          {data.total > data.limit && (
            <nav
              className="finance-pagination"
              aria-label="Phân trang sổ thu chi"
            >
              <button
                type="button"
                className="prep-btn-secondary"
                disabled={page === 1}
                onClick={() => setPage(page - 1)}
              >
                ← Trước
              </button>
              <span>
                Trang {page} / {Math.ceil(data.total / data.limit)} ·{' '}
                {data.total} giao dịch
              </span>
              <button
                type="button"
                className="prep-btn-secondary"
                disabled={page * data.limit >= data.total}
                onClick={() => setPage(page + 1)}
              >
                Sau →
              </button>
            </nav>
          )}
        </>
      )}
      {selectedId && (
        <FinanceDialog
          title="Chi tiết giao dịch"
          drawer
          onClose={() => {
            setSelectedId(null)
            setDetail(null)
            setReceipt(null)
          }}
        >
          {!entry && !detailError && <p role="status">Đang tải chi tiết…</p>}
          {detailError && (
            <div role="alert" className="finance-error">
              {detailError}
              <button type="button" onClick={refresh}>
                Thử lại
              </button>
            </div>
          )}
          {entry && detail && (
            <div className="finance-detail">
              <p className="finance-eyebrow">
                {entry.voided_at
                  ? 'ĐÃ HỦY GHI NHẬN'
                  : entry.entry_type === 'contribution'
                    ? 'KHOẢN ĐÓNG GÓP'
                    : 'KHOẢN CHI'}
              </p>
              <h3>{entry.title}</h3>
              <p className="finance-detail-amount">
                {entry.payment_method === 'in_kind'
                  ? entry.in_kind_description
                  : financeMoney(entry.amount_vnd)}
              </p>
              {entry.voided_at && (
                <p className="finance-void-note">
                  Đã hủy · {entry.void_reason}
                  <br />
                  Không được tính vào tổng tiền.
                </p>
              )}
              <dl>
                <dt>
                  Ngày {entry.entry_type === 'contribution' ? 'nhận' : 'chi'}
                </dt>
                <dd>{financeDate(entry.occurred_at)}</dd>
                <dt>
                  {entry.entry_type === 'contribution'
                    ? 'Người / hộ đóng góp'
                    : 'Người chi'}
                </dt>
                <dd>{entry.actor_name}</dd>
                <dt>Hình thức</dt>
                <dd>{financeMethods[entry.payment_method]}</dd>
                <dt>Người ghi ban đầu</dt>
                <dd>{entry.recorded_by_name || 'Chưa rõ người ghi'}</dd>
                <dt>Thời điểm ghi</dt>
                <dd>{financeTime(entry.created_at)} (giờ Việt Nam)</dd>
              </dl>
              <h4>Ghi chú</h4>
              <p className="finance-note">
                {entry.note || 'Không có ghi chú.'}
              </p>
              <h4>Chứng từ</h4>
              {entry.receipt_path ? (
                <button
                  type="button"
                  className="prep-btn-secondary"
                  disabled={receiptBusy}
                  onClick={() => void showReceipt(entry.receipt_path!)}
                >
                  {receiptBusy ? 'Đang tải ảnh…' : '▧ Xem ảnh chứng từ'}
                </button>
              ) : (
                <p>
                  Chưa có chứng từ. Khoản ghi này chưa được xác minh tự động.
                </p>
              )}
              {receiptError && (
                <p className="finance-error" role="alert">
                  {receiptError}
                </p>
              )}
              <h4>Lịch sử ghi nhận</h4>
              <ol className="finance-history">
                {detail.history.map((item) => (
                  <HistoryItem
                    key={item.id}
                    item={item}
                    onReceipt={(path) => void showReceipt(path)}
                  />
                ))}
              </ol>
              {detail.history.length === 0 && (
                <p>Khoản ghi từ trước chưa có lịch sử thay đổi.</p>
              )}
              {detail.can_write && !entry.voided_at && (
                <footer className="finance-detail-actions">
                  <button
                    type="button"
                    className="prep-btn-primary"
                    onClick={() => setForm({ type: entry.entry_type, entry })}
                  >
                    Sửa giao dịch
                  </button>
                  <button
                    type="button"
                    className="finance-danger"
                    onClick={() => {
                      setVoidReason('')
                      setVoidError('')
                      setVoiding(true)
                    }}
                  >
                    Hủy ghi nhận
                  </button>
                </footer>
              )}
            </div>
          )}
        </FinanceDialog>
      )}
      {receipt && (
        <FinanceDialog title="Ảnh chứng từ" onClose={() => setReceipt(null)}>
          <figure className="finance-receipt">
            <img src={receipt.data_url} alt={`Chứng từ: ${receipt.name}`} />
            <figcaption>
              {receipt.name} · Có ảnh không đồng nghĩa khoản ghi đã được xác
              minh.
            </figcaption>
          </figure>
        </FinanceDialog>
      )}
      {form && (
        <FinanceForm
          key={form.entry?.id ?? form.type}
          {...form}
          eventTitle={eventTitle}
          recorder={recorder}
          onSave={save}
          onClose={() => {
            setForm(null)
            refresh()
          }}
        />
      )}
      {voiding && entry && (
        <FinanceDialog
          title="Hủy ghi nhận"
          busy={voidBusy}
          onClose={() => {
            setVoiding(false)
            refresh()
          }}
        >
          <form className="finance-form" onSubmit={(e) => void cancelEntry(e)}>
            <p>
              Khoản “{entry.title}” sẽ được loại khỏi tổng. Nội dung, chứng từ
              và lý do hủy vẫn được giữ lại cho cả gia đình xem.
            </p>
            <label>
              Lý do hủy *
              <textarea
                autoFocus
                required
                minLength={3}
                maxLength={500}
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                disabled={voidBusy}
                rows={3}
              />
            </label>
            {voidError && (
              <p className="finance-error" role="alert">
                {voidError}
              </p>
            )}
            <footer>
              <button
                type="button"
                className="prep-btn-secondary"
                disabled={voidBusy}
                onClick={() => {
                  setVoiding(false)
                  refresh()
                }}
              >
                Giữ lại
              </button>
              <button
                className="finance-danger"
                type="submit"
                disabled={voidBusy}
              >
                {voidBusy ? 'Đang hủy…' : 'Xác nhận hủy ghi nhận'}
              </button>
            </footer>
          </form>
        </FinanceDialog>
      )}
    </section>
  )
}
