import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { hasCustomerRole } from '../../api/cart.ts'
import { useAuth } from '../../auth/auth-context.ts'

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'

export type AccountTab = 'profile' | 'addresses' | 'orders' | 'wishlist'

type AccountShellProps = {
  activeTab: AccountTab
  title: string
  subtitle?: string
  action?: ReactNode
  children: ReactNode
}

const ROLE_LABELS: Record<string, string> = {
  CUSTOMER: 'Khách hàng',
  STAFF: 'Nhân viên',
  ADMIN: 'Quản trị viên',
}

function userInitial(name: string): string {
  const trimmed = name.trim()
  return trimmed.length > 0 ? trimmed.charAt(0).toUpperCase() : 'U'
}

function AccountShell({ activeTab, title, subtitle, action, children }: AccountShellProps) {
  const { user } = useAuth()
  const isCustomer = user != null && hasCustomerRole(user.roles)

  const navItems: Array<{ key: AccountTab; label: string; to: string; customerOnly?: boolean }> = [
    { key: 'profile', label: 'Hồ sơ tài khoản', to: '/profile' },
    { key: 'addresses', label: 'Sổ địa chỉ', to: '/addresses' },
    { key: 'orders', label: 'Đơn hàng của tôi', to: '/orders', customerOnly: true },
    { key: 'wishlist', label: 'Sản phẩm yêu thích', to: '/wishlist', customerOnly: true },
  ]

  const visibleNav = navItems.filter((item) => !item.customerOnly || isCustomer)

  return (
    <section className="mx-auto max-w-6xl px-4 py-8 md:px-6 md:py-12">
      {/* Top Account Banner */}
      <div className="flex flex-col gap-4 border-b border-line pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          {user ? (
            <span
              aria-hidden="true"
              className="inline-flex h-12 w-12 shrink-0 items-center justify-center bg-ink text-lg font-bold text-neon"
            >
              {userInitial(user.fullName)}
            </span>
          ) : null}
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-semibold tracking-tight text-ink md:text-3xl">{title}</h1>
              {user?.roles?.length ? (
                <span className="border border-line bg-neutral-50 px-2 py-0.5 text-[11px] font-semibold text-ash">
                  {user.roles.map((role) => ROLE_LABELS[role] ?? role).join(' · ')}
                </span>
              ) : null}
            </div>
            {subtitle ? <p className="mt-1 text-sm text-ash">{subtitle}</p> : null}
          </div>
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>

      {/* Sidebar + Main Content */}
      <div className="mt-8 grid gap-8 lg:grid-cols-[15rem_minmax(0,1fr)] lg:items-start">
        <aside className="lg:sticky lg:top-6">
          <nav aria-label="Điều hướng tài khoản" className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:pb-0">
            {visibleNav.map((item) => {
              const active = item.key === activeTab
              return (
                <Link
                  key={item.key}
                  to={item.to}
                  aria-current={active ? 'page' : undefined}
                  className={`inline-flex min-h-11 shrink-0 items-center border px-4 text-sm transition-colors ${
                    active
                      ? 'border-ink bg-neon font-semibold text-ink'
                      : 'border-line bg-white font-medium text-ink hover:border-ink hover:bg-neutral-50'
                  } ${focusRing}`}
                >
                  {item.label}
                </Link>
              )
            })}
          </nav>
        </aside>

        <div className="min-w-0">{children}</div>
      </div>
    </section>
  )
}

export default AccountShell
