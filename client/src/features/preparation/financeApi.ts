import { v2Request } from '../../lib/v2Api'

export type FinanceType = 'contribution' | 'expense'
export type PaymentMethod = 'cash' | 'bank_transfer' | 'in_kind'
export interface FinanceEntry {
  id: string
  entry_type: FinanceType
  title: string
  amount_vnd: string | null
  actor_name: string
  payment_method: PaymentMethod
  in_kind_description: string | null
  note: string
  occurred_at: string
  receipt_path: string | null
  recorded_by_name: string
  created_at: string
  updated_at: string
  version: number
  voided_at: string | null
  void_reason: string | null
}
export interface FinanceSummary {
  total_contribution: string
  total_expense: string
  balance: string
  contribution_count: number
  expense_count: number
  in_kind_count: number
  voided_count: number
}
export interface FinanceList {
  entries: FinanceEntry[]
  summary: FinanceSummary
  can_write: boolean
  total: number
  page: number
  limit: number
}
export interface FinanceHistory {
  id: string
  action: string
  created_at: string
  before_data: FinanceEntry | null
  after_data: FinanceEntry & { change_reason: string; changed_by_name: string }
}
export interface FinanceDetail {
  entry: FinanceEntry
  history: FinanceHistory[]
  can_write: boolean
}
export interface FinanceReceipt {
  name: string
  data_url: string
}
export interface FinanceInput {
  entry_type: FinanceType
  title: string
  amount_vnd: string | null
  actor_name: string
  payment_method: PaymentMethod
  in_kind_description: string | null
  note: string
  occurred_at: string
  request_id?: string
  version?: number
  reason?: string
  receipt?: FinanceReceipt | null
}
export const financeMoney = (value: string | null) =>
  `${BigInt(value ?? '0').toLocaleString('vi-VN')} đ`
export const financeDate = (value: string) =>
  value.slice(0, 10).split('-').reverse().join('/')
export const financeTime = (value: string) =>
  new Date(value).toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    dateStyle: 'short',
    timeStyle: 'short',
  })
export const financeMethods: Record<PaymentMethod, string> = {
  cash: 'Tiền mặt',
  bank_transfer: 'Chuyển khoản',
  in_kind: 'Hiện vật',
}
export const financeApi = (familyId: string, eventId: string) => {
  const base = `/api/v2/families/${encodeURIComponent(familyId)}/events/${encodeURIComponent(eventId)}/finances`
  return {
    list: (query: URLSearchParams) =>
      v2Request<FinanceList>(`${base}?${query}`),
    detail: (id: string) =>
      v2Request<FinanceDetail>(`${base}/${encodeURIComponent(id)}`),
    save: (body: FinanceInput, id?: string) =>
      v2Request<{ entry: FinanceEntry }>(
        `${base}${id ? `/${encodeURIComponent(id)}` : ''}`,
        { method: id ? 'PATCH' : 'POST', body: JSON.stringify(body) },
      ),
    void: (id: string, version: number, reason: string) =>
      v2Request<{ entry: FinanceEntry }>(
        `${base}/${encodeURIComponent(id)}/void`,
        { method: 'POST', body: JSON.stringify({ version, reason }) },
      ),
    receipt: (id: string, receipt: string) =>
      v2Request<FinanceReceipt>(
        `${base}/${encodeURIComponent(id)}/receipts/${encodeURIComponent(receipt)}`,
      ),
  }
}
