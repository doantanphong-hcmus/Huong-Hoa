import { formatVnd, type CheckoutResult, type Plan } from '../../lib/api'
import { formatDate, formatOrderCode, oneYearLater, seatPhrase, vndInWords } from './checkout'

function Brand({ className }: { className: string }) {
  return (
    <div className={className}>
      <span className="receipt-brand__name">Hương Hỏa</span>
      <span className="receipt-brand__rule" />
      <span className="receipt-brand__tagline">GÌN GIỮ<br />NẾP NHÀ VIỆT</span>
    </div>
  )
}

/** Biên nhận chỉ hiện khi in (nút "In biên nhận"); trên màn hình bị ẩn. */
export default function Receipt({ result, plan, start, buyer }: { result: CheckoutResult; plan?: Plan; start: Date; buyer: string }) {
  const amount = formatVnd(result.amount)
  const orderLabel = formatOrderCode(result.order_code, result.family_id)
  const seatSummary = result.plan === 'payg' && result.seat_count
    ? `${result.seat_count} tài khoản khởi tạo`
    : plan
      ? seatPhrase(plan)
      : ''

  return (
    <article className="receipt" aria-hidden="true">
      <Brand className="receipt-brand receipt__watermark" />
      <header className="receipt__head">
        <div>
          <Brand className="receipt-brand" />
          <p className="receipt__contact">TP. Hồ Chí Minh, Việt Nam · lienhe@huonghoa.vn · +84 90 123 4567</p>
        </div>
        <div className="receipt__no-wrap">
          <p className="receipt__no">Số: <strong>{orderLabel}</strong></p>
          {result.sandbox && <p className="receipt__sandbox">[SANDBOX / MOCK PAYMENT]</p>}
        </div>
      </header>

      <h1 className="receipt__title">Biên nhận thanh toán</h1>
      <p className="receipt__date">Ngày {start.getDate()} tháng {start.getMonth() + 1} năm {start.getFullYear()}</p>

      <dl className="receipt__fields">
        <dt>Họ và tên người nộp tiền:</dt><dd>{buyer}</dd>
        <dt>Email đăng nhập:</dt><dd>{result.email}</dd>
        <dt>Gia phả:</dt><dd>{result.family_name}</dd>
      </dl>

      <table className="receipt__table">
        <thead><tr><th>STT</th><th>Nội dung thu</th><th>Số tiền</th><th>Ghi chú</th></tr></thead>
        <tbody>
          <tr>
            <td>1</td>
            <td>{plan?.name ?? result.plan}{seatSummary && <><br /><small>{seatSummary}</small></>}</td>
            <td>{amount}</td>
            <td>Sử dụng 1 năm<br /><small>{formatDate(start)} → {formatDate(oneYearLater(start))}</small></td>
          </tr>
        </tbody>
        <tfoot><tr><td /><td>Cộng</td><td>{amount}</td><td /></tr></tfoot>
      </table>

      <p>Tổng số tiền (viết bằng chữ): <em>{vndInWords(result.amount)}.</em></p>
      <p>Hình thức thanh toán: {result.sandbox ? 'Mô phỏng [SANDBOX / MOCK PAYMENT]' : 'Trực tuyến (VietQR / PayOS)'}</p>

      <div className="receipt__signs">
        <div><strong>Người nộp tiền</strong><small>(Ký, ghi rõ họ tên)</small><span>{buyer}</span></div>
        <div><strong>Người thu tiền</strong><small>(Đơn vị phát hành)</small><span>Hương Hỏa</span></div>
      </div>

      <p className="receipt__foot">Biên nhận điện tử do Hương Hỏa phát hành, xác nhận bạn đã thanh toán gói dịch vụ. Biên nhận này không thay thế hóa đơn giá trị gia tăng.</p>
    </article>
  )
}
