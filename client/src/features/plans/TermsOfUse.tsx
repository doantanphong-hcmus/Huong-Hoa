/** Nội dung điều khoản sử dụng, hiện trong hộp thoại ở bước Xác nhận khi mua tài khoản. */
const SECTIONS: [string, string[]][] = [
  ['1. Dịch vụ Hương Hỏa', [
    'Hương Hỏa giúp gia đình lưu giữ gia phả, cây phả hệ, ngày giỗ theo lịch âm và việc chuẩn bị cho các dịp cúng giỗ.',
    'Khi thanh toán, bạn đồng ý với các điều khoản dưới đây. Nếu không đồng ý, vui lòng không tiếp tục mua.',
  ]],
  ['2. Tài khoản và vai trò Admin', [
    'Người mua là Admin của gia phả: được mời, cấp quyền và khóa tài khoản của người thân trong gia đình.',
    'Mật khẩu tạm chỉ hiện một lần sau khi thanh toán. Bạn cần đổi mật khẩu ở lần đăng nhập đầu tiên và tự giữ bí mật thông tin đăng nhập.',
    'Admin chịu trách nhiệm về những người mình mời vào gia phả và quyền đã cấp cho họ.',
  ]],
  ['3. Gói dịch vụ và thanh toán', [
    'Phí được tính theo năm, bắt đầu từ ngày thanh toán, đúng như giá hiển thị ở bước Xác nhận.',
    'Với gói tính theo đầu người, mỗi người thân được mời thêm sẽ phát sinh phí riêng theo đơn giá của gói.',
    'Phí đã thanh toán không được hoàn lại, trừ khi lỗi xuất phát từ phía Hương Hỏa.',
  ]],
  ['4. Hết hạn và gia hạn', [
    'Khi gói hết hạn mà chưa gia hạn, gia phả sẽ bị tạm khóa. Dữ liệu vẫn được giữ nguyên và mở lại ngay khi bạn gia hạn.',
  ]],
  ['5. Dữ liệu gia đình và quyền riêng tư', [
    'Thông tin gia phả, ngày sinh, ngày mất và hình ảnh bạn nhập thuộc về gia đình bạn. Chỉ những thành viên được Admin cấp quyền mới xem được.',
    'Hương Hỏa không bán và không chia sẻ dữ liệu của gia đình bạn cho bên thứ ba, trừ khi pháp luật yêu cầu.',
    'Khi nhập thông tin của người thân còn sống, bạn cần được họ đồng ý.',
  ]],
  ['6. Nội dung và hành vi không được phép', [
    'Không đăng nội dung vi phạm pháp luật, xúc phạm danh dự người khác hoặc trái thuần phong mỹ tục.',
    'Không dò mật khẩu, truy cập trái phép gia phả của gia đình khác hoặc làm gián đoạn hệ thống.',
    'Hương Hỏa có thể khóa tài khoản vi phạm các điều trên.',
  ]],
  ['7. Giới hạn trách nhiệm', [
    'Ngày âm lịch và ngày giỗ được quy đổi tự động. Với các dịp quan trọng, gia đình nên đối chiếu lại với lịch vạn niên hoặc người lớn trong họ.',
    'Hương Hỏa cố gắng giữ dịch vụ ổn định, nhưng không chịu trách nhiệm cho gián đoạn ngoài tầm kiểm soát như sự cố mạng hay thiên tai.',
  ]],
  ['8. Thay đổi điều khoản và liên hệ', [
    'Khi điều khoản thay đổi, Hương Hỏa sẽ báo trước cho Admin qua email đăng nhập.',
    'Mọi thắc mắc xin gửi về lienhe@huonghoa.vn hoặc gọi +84 90 123 4567.',
  ]],
]

export default function TermsOfUse() {
  return <>
    <p className="terms__updated">Cập nhật lần cuối: 12/12/2026</p>
    {SECTIONS.map(([heading, items]) => (
      <section key={heading}>
        <h3>{heading}</h3>
        <ul>{items.map((item) => <li key={item}>{item}</li>)}</ul>
      </section>
    ))}
  </>
}
