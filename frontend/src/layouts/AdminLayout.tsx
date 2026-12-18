import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { hasAdminOnlyRole, hasAdminOrStaffRole } from '../api/admin.ts'
import { useAuth } from '../auth/auth-context.ts'
import { useSupportBadge } from '../components/support/useSupportBadge.ts'
import { useTrendAlertBadge } from '../components/trends/useTrendAlertBadge.ts'

const focusRing =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'

function AdminLayout() {
  const { user, isInitializing, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  const canAccess = Boolean(user && hasAdminOrStaffRole(user.roles))
  const isAdmin = Boolean(user && hasAdminOnlyRole(user.roles))
  const supportBadge = useSupportBadge(canAccess)
  const trendUnread = useTrendAlertBadge(isAdmin)
  const chatBadge = supportBadge ? supportBadge.waitingCount + supportBadge.myUnreadCount : 0

  useEffect(() => {
    if (isInitializing || user) {
      return
    }
    const timer = window.setTimeout(() => {
      navigate('/login', { replace: true, state: { from: location.pathname } })
    }, 0)
    return () => window.clearTimeout(timer)
  }, [isInitializing, user, navigate, location.pathname])

  if (isInitializing || !user) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-16">
        <p className="text-sm text-ash">Đang kiểm tra quyền truy cập quản trị...</p>
      </div>
    )
  }

  if (!canAccess) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <p className="text-xs font-semibold tracking-wider text-ash uppercase">403 · Không có quyền truy cập</p>
        <h1 className="mt-2 text-2xl font-semibold text-ink">Khu vực dành cho Quản trị viên</h1>
        <p className="mt-3 text-sm leading-6 text-ash">
          Tài khoản <span className="font-semibold text-ink">{user.username}</span> không có vai trò Quản trị viên hoặc
          Nhân viên.
        </p>
        <Link
          to="/"
          className={`mt-6 inline-flex min-h-11 items-center bg-neon px-6 text-sm font-semibold text-ink hover:bg-neon/80 ${focusRing}`}
        >
          Về trang cửa hàng
        </Link>
      </div>
    )
  }

  const navItems: Array<{ to: string; label: string; end: boolean; badge?: number }> = [
    { to: '/admin', label: 'Tổng quan', end: true },
    { to: '/admin/products', label: 'Sản phẩm & Kho', end: false },
    { to: '/admin/catalog', label: 'Danh mục & Thuộc tính', end: false },
    { to: '/admin/orders', label: 'Đơn hàng', end: false },
    { to: '/admin/payments', label: 'Thanh toán', end: false },
    { to: '/admin/customers', label: 'Khách hàng', end: false },
    { to: '/admin/reviews', label: 'Đánh giá', end: false },
    { to: '/admin/support', label: 'Chat hỗ trợ', end: false, badge: chatBadge },
    ...(isAdmin
      ? [
          { to: '/admin/vouchers', label: 'Mã giảm giá', end: false },
          { to: '/admin/showcase', label: 'Trưng bày trang chủ', end: false },
          { to: '/admin/trend-alerts', label: 'Cảnh báo xu hướng', end: false, badge: trendUnread },
          { to: '/admin/trends', label: 'Dữ liệu xu hướng', end: false },
          { to: '/admin/accounts', label: 'Nhân viên & phân quyền', end: false },
        ]
      : []),
  ]

  function navLinkClass({ isActive }: { isActive: boolean }) {
    return [
      'flex items-center justify-between gap-2 px-3 py-2.5 text-sm font-medium transition-colors',
      focusRing,
      isActive ? 'bg-neon font-semibold text-ink' : 'text-ink hover:bg-line/70',
    ].join(' ')
  }

  return (
    <div className="min-h-screen bg-white text-ink">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 border-b border-line bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 sm:px-4 md:px-6 md:py-3">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className={`inline-flex h-9 items-center border border-line px-2.5 text-xs font-semibold text-ink lg:hidden ${focusRing}`}
            >
              {mobileMenuOpen ? 'Đóng' : 'Menu'}
            </button>
            <Link to="/admin" className={`inline-flex min-w-0 items-center gap-2 ${focusRing}`}>
              <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center bg-ink text-xs font-bold text-neon">
                DS
              </span>
              <span className="truncate text-sm font-bold tracking-tight text-ink sm:text-base">
                DatSellerShop <span className="bg-neon px-1.5 py-0.5 text-[11px] font-semibold">Admin</span>
              </span>
            </Link>
          </div>

          <div className="flex shrink-0 items-center gap-2 text-sm sm:gap-3">
            <span className="hidden text-xs text-ash md:inline">
              {user.fullName} ({isAdmin ? 'Quản trị viên' : 'Nhân viên'})
            </span>
            <Link
              to="/"
              className={`inline-flex h-9 items-center border border-ink px-2.5 text-xs font-semibold text-ink hover:bg-ink hover:text-white sm:px-3 ${focusRing}`}
            >
              Cửa hàng
            </Link>
            <button
              type="button"
              onClick={() => {
                logout()
                navigate('/', { replace: true })
              }}
              className={`inline-flex h-9 items-center border border-line px-2.5 text-xs font-medium text-ink hover:border-ink sm:px-3 ${focusRing}`}
            >
              Đăng xuất
            </button>
          </div>
        </div>
      </header>

      <div className="flex">
        {/* Sidebar Desktop */}
        <aside className="hidden w-60 shrink-0 border-r border-line bg-white p-4 lg:block">
          <nav className="space-y-1" aria-label="Quản trị">
            {navItems.map((item) => (
              <NavLink key={item.to} to={item.to} end={item.end} className={navLinkClass}>
                <span>{item.label}</span>
                {item.badge != null && item.badge > 0 ? (
                  <span className="inline-flex min-h-5 min-w-5 items-center justify-center bg-ink px-1.5 text-[11px] font-semibold text-white">
                    {item.badge > 99 ? '99+' : item.badge}
                  </span>
                ) : null}
              </NavLink>
            ))}
          </nav>
        </aside>

        {/* Mobile Drawer */}
        {mobileMenuOpen ? (
          <div className="fixed inset-0 z-30 flex lg:hidden">
            <div className="w-64 border-r border-ink bg-white p-4">
              <div className="mb-4 flex items-center justify-between border-b border-line pb-3">
                <span className="text-sm font-bold text-ink">Danh mục quản trị</span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="text-xs font-semibold text-ash hover:text-ink"
                >
                  Đóng
                </button>
              </div>
              <nav className="space-y-1">
                {navItems.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    className={navLinkClass}
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    <span>{item.label}</span>
                    {item.badge != null && item.badge > 0 ? (
                      <span className="inline-flex min-h-5 min-w-5 items-center justify-center bg-ink px-1.5 text-[11px] font-semibold text-white">
                        {item.badge > 99 ? '99+' : item.badge}
                      </span>
                    ) : null}
                  </NavLink>
                ))}
              </nav>
            </div>
            <div className="flex-1 bg-ink/40" onClick={() => setMobileMenuOpen(false)} />
          </div>
        ) : null}

        {/* Main Content */}
        <main className="min-w-0 flex-1 p-4 md:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}

export default AdminLayout
