import { formatV2Vnd, type V2BillingOrder } from '../../lib/v2Api'
import { formatDate, oneYearLater, vndInWords } from '../plans/checkout'

function Brand({ className }: { className: string }) {
  return (
    <div className={className}>
      <span className="receipt-brand__name">Hương Hỏa</span>
      <span className="receipt-brand__rule" />
      <span className="receipt-brand__tagline">GÌN GIỮ<br />NẾP NHÀ VIỆT</span>
    </div>
  )
}

export default function V2Receipt({
  order,
  buyerName,
  buyerEmail,
  familyName,
}: {
  order: V2BillingOrder
  buyerName: string
  buyerEmail: string
  familyName: string
}) {
  const paidDate = order.paid_at ? new Date(order.paid_at) : new Date()
  const isLifetime = order.order_type === 'lifetime' || order.billing_cycle === 'lifetime'
  const periodLabel = isLifetime
    ? 'Sử dụng vĩnh viễn (trọn đời)'
    : `Chu kỳ 1 năm (${formatDate(paidDate)} → ${formatDate(oneYearLater(paidDate))})`

  return (
    <article className="receipt" aria-hidden="true">
      <Brand className="receipt-brand receipt__watermark" />
      <header className="receipt__head">
        <div>
          <Brand className="receipt-brand" />
          <p className="receipt__contact">TP. Hồ Chí Minh, Việt Nam · lienhe@huonghoa.vn · +84 90 123 4567</p>
        </div>
        <div className="receipt__no-wrap">
          <p className="receipt__no">Số: <strong>HH-{order.order_code}</strong></p>
          {order.sandbox && <p className="receipt__sandbox">[SANDBOX / LOCAL DB PREVIEW]</p>}
        </div>
      </header>

      <h1 className="receipt__title">Biên nhận thanh toán</h1>
      <p className="receipt__date">Ngày {paidDate.getDate()} tháng {paidDate.getMonth() + 1} năm {paidDate.getFullYear()}</p>

      <dl className="receipt__fields">
        <dt>Người thanh toán:</dt><dd>{buyerName || order.buyer_name || 'Trưởng tộc / Admin'}</dd>
        <dt>Email tài khoản:</dt><dd>{buyerEmail || order.buyer_email || '—'}</dd>
        <dt>Gia phả áp dụng:</dt><dd>{familyName || order.family_name}</dd>
      </dl>

      <table className="receipt__table">
        <thead><tr><th>STT</th><th>Nội dung dịch vụ</th><th>Số tiền</th><th>Thời hạn</th></tr></thead>
        <tbody>
          <tr>
            <td>1</td>
            <td>
              {order.target_name ?? order.target_plan_code ?? order.addon_code}
              {order.proration_credit_vnd > 0 && (
                <><br /><small>Giá gốc {formatV2Vnd(order.subtotal_vnd)} · Khấu trừ gói cũ -{formatV2Vnd(order.proration_credit_vnd)}</small></>
              )}
            </td>
            <td>{formatV2Vnd(order.total_vnd)}</td>
            <td>{periodLabel}</td>
          </tr>
        </tbody>
        <tfoot><tr><td /><td>Tổng cộng thanh toán</td><td>{formatV2Vnd(order.total_vnd)}</td><td /></tr></tfoot>
      </table>

      <p>Tổng số tiền (viết bằng chữ): <em>{vndInWords(order.total_vnd)}.</em></p>
      <p>Hình thức thanh toán: {order.sandbox ? 'Mô phỏng nội bộ [SANDBOX / LOCAL DB]' : 'Chuyển khoản VietQR / PayOS'}</p>

      <div className="receipt__signs">
        <div><strong>Người nộp tiền</strong><small>(Ký, ghi rõ họ tên)</small><span>{buyerName || 'Đại diện gia đình'}</span></div>
        <div><strong>Người thu tiền</strong><small>(Đơn vị phát hành)</small><span>Hương Hỏa</span></div>
      </div>

      <p className="receipt__foot">Biên nhận điện tử do Hương Hỏa phát hành, xác nhận gói dịch vụ đã được kích hoạt cho gia phả.</p>
    </article>
  )
}
