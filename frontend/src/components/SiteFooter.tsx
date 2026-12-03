import { Link } from 'react-router'

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neon'

function SiteFooter() {
  function scrollToTop() {
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <footer className="border-t border-ink bg-ink text-white">
      <div className="mx-auto max-w-7xl px-4 py-12 md:px-6 md:py-14">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-12">
          {/* Brand Column */}
          <div className="lg:col-span-4">
            <Link to="/" className={`inline-flex items-center ${focusRing}`}>
              <span className="text-lg font-bold tracking-tight text-white">
                DatSeller<span className="bg-neon px-1 text-ink">Shop</span>
              </span>
            </Link>

            <p className="mt-4 max-w-sm text-sm leading-6 text-white/75">
              Thời trang streetwear và tối giản hiện đại. Mua sắm trực tuyến nhanh chóng cùng trải nghiệm thử đồ bằng AI.
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-2">
              <span className="border border-white/25 px-2.5 py-1 text-[11px] font-semibold tracking-wide text-white/90">
                COD
              </span>
              <span className="border border-neon/60 bg-neon/10 px-2.5 py-1 text-[11px] font-semibold tracking-wide text-neon">
                VNPay
              </span>
            </div>
          </div>

          {/* Shop Links */}
          <div className="lg:col-span-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-neon">Mua sắm</h2>
            <ul className="mt-4 space-y-2.5 text-sm text-white/80">
              <li>
                <Link to="/" className={`hover:text-neon hover:underline ${focusRing}`}>
                  Trang chủ
                </Link>
              </li>
              <li>
                <Link to="/shop" className={`hover:text-neon hover:underline ${focusRing}`}>
                  Tất cả sản phẩm
                </Link>
              </li>
              <li>
                <Link to="/try-on" className={`hover:text-neon hover:underline ${focusRing}`}>
                  Thử đồ AI
                </Link>
              </li>
              <li>
                <Link to="/cart" className={`hover:text-neon hover:underline ${focusRing}`}>
                  Giỏ hàng
                </Link>
              </li>
            </ul>
          </div>

          {/* Account Links */}
          <div className="lg:col-span-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-neon">Tài khoản</h2>
            <ul className="mt-4 space-y-2.5 text-sm text-white/80">
              <li>
                <Link to="/profile" className={`hover:text-neon hover:underline ${focusRing}`}>
                  Hồ sơ tài khoản
                </Link>
              </li>
              <li>
                <Link to="/orders" className={`hover:text-neon hover:underline ${focusRing}`}>
                  Đơn hàng của tôi
                </Link>
              </li>
              <li>
                <Link to="/addresses" className={`hover:text-neon hover:underline ${focusRing}`}>
                  Sổ địa chỉ
                </Link>
              </li>
              <li>
                <Link to="/wishlist" className={`hover:text-neon hover:underline ${focusRing}`}>
                  Sản phẩm yêu thích
                </Link>
              </li>
            </ul>
          </div>

          {/* Support & Store Info */}
          <div className="lg:col-span-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-neon">Hỗ trợ khách hàng</h2>
            <ul className="mt-4 space-y-2.5 text-sm text-white/80">
              <li>Đổi trả linh hoạt trong 7 ngày</li>
              <li>Giao hàng toàn quốc</li>
              <li>
                Email:{' '}
                <a href="mailto:support@datsellershop.vn" className={`text-white underline hover:text-neon ${focusRing}`}>
                  support@datsellershop.vn
                </a>
              </li>
              <li className="text-white/65">08:30 – 21:30 (Thứ 2 – Chủ nhật)</li>
            </ul>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="mt-10 flex flex-col gap-4 border-t border-white/15 pt-6 text-xs text-white/65 sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} DatSellerShop. Bảo lưu mọi quyền.</p>
          <button
            type="button"
            onClick={scrollToTop}
            className={`inline-flex w-fit items-center gap-1.5 border border-white/25 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:border-neon hover:text-neon ${focusRing}`}
          >
            Lên đầu trang ↑
          </button>
        </div>
      </div>
    </footer>
  )
}

export default SiteFooter
