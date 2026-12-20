import { useCallback, useEffect, useState } from 'react'
import OnboardingShell from '../../components/OnboardingShell'
import { formatV2Vnd, v2BillingApi, type V2BillingOrder } from '../../lib/v2Api'

export default function V2PayForMePage({
  publicToken,
  onHome,
}: {
  publicToken: string
  onHome: () => void
}) {
  const [order, setOrder] = useState<V2BillingOrder | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      const data = await v2BillingApi.getOrderByToken(publicToken)
      setOrder(data)
      setError('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tải được thông tin đơn thanh toán.')
    }
  }, [publicToken])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (!order || order.status !== 'pending') return undefined
    const timer = window.setInterval(() => {
      void load()
    }, 3000)
    return () => window.clearInterval(timer)
  }, [order, load])

  const confirmSandbox = async () => {
    setBusy(true)
    try {
      setOrder(await v2BillingApi.sandboxConfirm(publicToken))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không xác nhận được giao dịch.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <OnboardingShell actions={<button type="button" className="onb-link" onClick={onHome}>← Về Hương Hỏa</button>}>
      <section className="purchase-done">
        {error && !order && <p className="onb-error" role="alert">{error}</p>}
        {!order && !error && <p role="status">Đang tải thông tin thanh toán hộ…</p>}
        {order && (
          <>
            {order.sandbox && <p className="sandbox-badge">[SANDBOX / LOCAL DB PREVIEW]</p>}
            <p className="purchase-done__eyebrow">THANH TOÁN HỘ CHO GIA ĐÌNH</p>
            <h1>{order.family_name}</h1>
            <p className="purchase-done__lead">
              Đơn #{order.order_code} · <strong>{order.target_name}</strong> · Số tiền{' '}
              <strong>{formatV2Vnd(order.total_vnd)}</strong>
            </p>

            {order.status === 'paid' ? (
              <div className="purchase-done__next" style={{ textAlign: 'center', marginTop: 24 }}>
                <p style={{ fontSize: 18, fontWeight: 600, color: '#2f6b2a', margin: 0 }}>
                  ✓ Đã thanh toán thành công! Gói dịch vụ của gia đình đã được mở khóa.
                </p>
              </div>
            ) : (
              <>
                {order.qr_code && (
                  <div className="purchase-pending__qr">
                    <img src={order.qr_code} alt={`Mã VietQR thanh toán đơn #${order.order_code}`} />
                  </div>
                )}
                <p className="purchase-done__note" role="status">
                  Trang này tự động cập nhật trạng thái mỗi 3 giây sau khi quét mã chuyển khoản. Không cần đăng nhập tài khoản để thanh toán hộ.
                </p>
                {order.sandbox && (
                  <div className="purchase-done__tools">
                    <button type="button" className="onb-btn" disabled={busy} onClick={() => void confirmSandbox()}>
                      {busy ? 'Đang xử lý…' : 'Giả lập chuyển khoản thành công (Sandbox)'}
                    </button>
                  </div>
                )}
              </>
            )}
          </>
        )}
      </section>
    </OnboardingShell>
  )
}
