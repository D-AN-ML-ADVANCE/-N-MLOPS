import type { Metadata } from "next";
import Link from "next/link";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import SkipLink from "@/components/SkipLink";


export const metadata: Metadata = {
  title: "Chính sách quyền riêng tư",
  description: "Cách QueueLess sử dụng và lưu trữ thông tin đăng ký khám.",
};

const SECTIONS = [
  {
    heading: "Thông tin được thu thập",
    body: [
      "Khi đăng ký, bạn cung cấp số điện thoại, họ tên, tuổi và khoa khám. Bạn có thể cung cấp thêm mức ưu tiên và triệu chứng. Hệ thống lưu số thứ tự, trạng thái, phòng được phân và thời điểm xử lý lượt khám.",
      "Biểu mẫu đăng ký không yêu cầu hồ sơ bệnh án, chẩn đoán, đơn thuốc hay thông tin thanh toán. Bạn có thể bỏ trống phần triệu chứng.",
    ],
  },
  {
    heading: "Mục đích sử dụng",
    body: ["Số điện thoại dùng để xác thực bằng mã OTP, tra cứu và hủy lượt khám. Nhân viên có quyền truy cập sử dụng thông tin đăng ký để tiếp nhận, phân phòng và gọi số."],
  },
  {
    heading: "Thông tin trên màn hình công cộng",
    body: ["Bảng công cộng hiển thị khoa, bác sĩ, phòng, giờ khám và số người chờ. Họ tên, điện thoại và lý do khám không hiển thị trên bảng này. Hãy xác thực số điện thoại để xem lượt của bạn."],
  },
  {
    heading: "Thời gian lưu trữ",
    body: ["Thời hạn lưu lượt khám mặc định là 90 ngày. Đơn vị vận hành có thể điều chỉnh thời hạn này. Khi dọn dữ liệu, hệ thống xóa các lượt đã quá hạn. Bộ dữ liệu lịch sử dùng để minh họa trên trang quản trị là dữ liệu giả lập."],
  },
  {
    heading: "Yêu cầu liên quan đến dữ liệu cá nhân",
    body: [
      "Bạn có thể liên hệ quầy đăng ký để yêu cầu xem, chỉnh sửa hoặc xóa thông tin. Hủy lượt khám và yêu cầu xóa dữ liệu là hai thao tác riêng. Khi đăng ký, bạn đồng ý cho hệ thống xử lý thông tin theo nội dung trên trang này.",
      "Đây là bản thử nghiệm. Vui lòng chỉ sử dụng thông tin giả lập. Trước khi sử dụng dữ liệu thật, đơn vị vận hành cần rà soát thông báo đồng ý, quy trình xử lý yêu cầu và dịch vụ gửi tin nhắn.",
    ],
  },
  {
    heading: "Bảo mật tài khoản",
    body: ["Phiên đăng nhập có thời hạn. Hệ thống kiểm tra quyền của nhân viên khi xử lý yêu cầu. Mã OTP có hiệu lực trong 5 phút với tối đa 5 lần thử. Số lần gửi và xác thực mã có giới hạn."],
  },
];

export default function PrivacyPage() {
  return (
    <>
      <SkipLink />
      <main id="main" className="min-h-screen bg-[#f6f9fc] px-6 py-10">
      <div className="mx-auto max-w-3xl">
        <div className="mb-8 flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center min-h-[24px] text-sm font-semibold text-ink-subtle transition hover:text-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            ← Về trang chủ
          </Link>

          <LanguageSwitcher />
        </div>

        <p className="text-sm font-bold uppercase tracking-widest text-blue-600">
          QUEUELESS
        </p>

        <h1 className="mt-2 text-4xl font-extrabold tracking-tight text-slate-950">
          Chính sách quyền riêng tư
        </h1>

        <p className="mt-3 text-ink-subtle">
          Thông tin QueueLess lưu trữ, mục đích sử dụng và thời gian lưu giữ.
        </p>

        <div className="mt-8 space-y-4">
          {SECTIONS.map((section) => (
            <section
              key={section.heading}
              className="rounded-2xl border border-border bg-surface p-6 shadow-sm"
            >
              <h2 className="text-lg font-bold text-ink">
                {section.heading}
              </h2>

              <div className="mt-2 space-y-2">
                {section.body.map((paragraph, index) => (
                  <p key={index} className="max-w-[48ch] text-sm leading-6 text-ink-muted">
                    {paragraph}
                  </p>
                ))}
              </div>
            </section>
          ))}
        </div>

        <p className="mt-8 text-center text-xs font-medium text-ink-subtle">
          Nếu có thắc mắc, vui lòng liên hệ quầy tiếp nhận hoặc đơn vị vận hành QueueLess.
        </p>
      </div>
      </main>
    </>
  );
}
