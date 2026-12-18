import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useNavigate } from 'react-router'
import { hasAdminOrStaffRole } from '../api/admin.ts'
import { hasCustomerRole } from '../api/cart.ts'
import { useAuth } from '../auth/auth-context.ts'
import { useCart } from '../cart/cart-context.ts'
import { useWishlist } from '../wishlist/wishlist-context.ts'
import HeaderSearch from './HeaderSearch.tsx'

const links = [
  { to: '/shop', label: 'Sản phẩm', end: false },
  { to: '/trends', label: 'Xu hướng', end: false },
  { to: '/try-on', label: 'Thử đồ AI', end: false },
]

function BrandLogo() {
  return (
    <span className="inline-flex items-center">
      <span className="text-lg font-bold tracking-tight text-ink">
        DatSeller<span className="bg-neon px-1 text-ink">Shop</span>
      </span>
    </span>
  )
}

const focusRing =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'

function navClassName({ isActive }: { isActive: boolean }) {
  return [
    'inline-flex h-10 items-center px-3 text-sm font-medium text-ink',
    'border-b-2 transition-colors',
    focusRing,
    isActive ? 'border-neon' : 'border-transparent hover:border-neon',
  ].join(' ')
}

function CartLink({ onNavigate }: { onNavigate: () => void }) {
  const { user, isInitializing } = useAuth()
  const { cart } = useCart()
  const count =
    !isInitializing && cart && (!user || hasCustomerRole(user.roles)) && (user || cart.totalQuantity > 0)
      ? cart.totalQuantity
      : null

  return (
    <NavLink to="/cart" className={navClassName} onClick={onNavigate}>
      <span className="inline-flex items-center gap-1.5">
        <span>Giỏ hàng</span>
        {count != null ? (
          <span className="inline-flex h-5 min-w-5 items-center justify-center bg-neon px-1.5 text-xs font-semibold leading-none text-ink">
            {count}
          </span>
        ) : null}
      </span>
    </NavLink>
  )
}

function WishlistLink({ onNavigate }: { onNavigate: () => void }) {
  const { user, isInitializing } = useAuth()
  const { wishlist, phase } = useWishlist()
  const count =
    !isInitializing && user && hasCustomerRole(user.roles) && phase === 'ready' && wishlist ? wishlist.itemCount : null

  return (
    <NavLink to="/wishlist" className={navClassName} onClick={onNavigate}>
      <span className="inline-flex items-center gap-1.5">
        <span>Yêu thích</span>
        {count != null ? (
          <span className="inline-flex h-5 min-w-5 items-center justify-center bg-neon px-1.5 text-xs font-semibold leading-none text-ink">
            {count}
          </span>
        ) : null}
      </span>
    </NavLink>
  )
}

function AccountDropdown({
  fullName,
  isAdminOrStaff,
  onLogout,
}: {
  fullName: string
  isAdminOrStaff: boolean
  onLogout: () => void
}) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!open) {
      return
    }
    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handlePointerDown)
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  return (
    <div ref={containerRef} className="relative ml-2">
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((current) => !current)}
        className={`inline-flex h-10 items-center gap-1.5 border border-line px-3 text-sm font-semibold text-ink hover:border-ink ${focusRing}`}
      >
        <span className="max-w-40 truncate">{fullName}</span>
        <svg
          className={`h-4 w-4 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
          viewBox="0 0 20 20"
          fill="currentColor"
          aria-hidden="true"
        >
          <path
            fillRule="evenodd"
            d="M5.23 7.21a.75.75 0 0 1 1.06.02L10 11.168l3.71-3.938a.75.75 0 1 1 1.08 1.04l-4.25 4.5a.75.75 0 0 1-1.08 0l-4.25-4.5a.75.75 0 0 1 .02-1.06Z"
            clipRule="evenodd"
          />
        </svg>
      </button>

      {open ? (
        <div
          role="menu"
          className="absolute right-0 z-30 mt-1 w-48 border border-ink bg-white py-1 shadow-sm"
        >
          {isAdminOrStaff ? (
            <>
              <Link
                to="/admin"
                role="menuitem"
                onClick={() => setOpen(false)}
                className={`block bg-neon/40 px-4 py-2.5 text-sm font-semibold text-ink hover:bg-neon ${focusRing}`}
              >
                Trang quản trị
              </Link>
              <div className="my-1 border-t border-line" />
            </>
          ) : null}
          <Link
            to="/profile"
            role="menuitem"
            onClick={() => setOpen(false)}
            className={`block px-4 py-2.5 text-sm font-medium text-ink hover:bg-neon/40 ${focusRing}`}
          >
            Tài khoản
          </Link>
          <Link
            to="/addresses"
            role="menuitem"
            onClick={() => setOpen(false)}
            className={`block px-4 py-2.5 text-sm font-medium text-ink hover:bg-neon/40 ${focusRing}`}
          >
            Địa chỉ
          </Link>
          <Link
            to="/orders"
            role="menuitem"
            onClick={() => setOpen(false)}
            className={`block px-4 py-2.5 text-sm font-medium text-ink hover:bg-neon/40 ${focusRing}`}
          >
            Đơn hàng
          </Link>
          <div className="my-1 border-t border-line" />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false)
              onLogout()
            }}
            className={`block w-full px-4 py-2.5 text-left text-sm font-medium text-ink hover:bg-sun/40 ${focusRing}`}
          >
            Đăng xuất
          </button>
        </div>
      ) : null}
    </div>
  )
}

function AuthActions({
  onNavigate,
  variant = 'inline',
}: {
  onNavigate: () => void
  variant?: 'dropdown' | 'inline'
}) {
  const { user, isInitializing, sessionError, logout, retrySession } = useAuth()
  const navigate = useNavigate()

  if (isInitializing) {
    return null
  }

  function handleLogout() {
    onNavigate()
    navigate('/', { replace: true })
    logout()
  }

  if (user) {
    const isAdminOrStaff = hasAdminOrStaffRole(user.roles)
    if (variant === 'dropdown') {
      return (
        <AccountDropdown
          fullName={user.fullName}
          isAdminOrStaff={isAdminOrStaff}
          onLogout={handleLogout}
        />
      )
    }

    return (
      <>
        <span className="block max-w-40 truncate px-3 py-2 text-sm font-semibold text-ink" title={user.fullName}>
          {user.fullName}
        </span>
        {isAdminOrStaff ? (
          <NavLink to="/admin" className={navClassName} onClick={onNavigate}>
            Trang quản trị
          </NavLink>
        ) : null}
        <NavLink to="/profile" className={navClassName} onClick={onNavigate}>
          Tài khoản
        </NavLink>
        <NavLink to="/addresses" className={navClassName} onClick={onNavigate}>
          Địa chỉ
        </NavLink>
        <NavLink to="/orders" className={navClassName} onClick={onNavigate}>
          Đơn hàng
        </NavLink>
        <button
          type="button"
          className={`block min-h-11 px-3 py-2 text-left text-sm font-medium text-ink ${focusRing}`}
          onClick={handleLogout}
        >
          Đăng xuất
        </button>
      </>
    )
  }

  return (
    <>
      {sessionError ? (
        <button
          type="button"
          className={`block min-h-11 px-3 py-2 text-left text-sm font-medium text-ink ${focusRing}`}
          onClick={() => {
            onNavigate()
            void retrySession()
          }}
        >
          Thử lại phiên
        </button>
      ) : null}
      <NavLink
        to="/login"
        className={
          variant === 'dropdown'
            ? `ml-2 inline-flex h-10 items-center border border-ink px-4 text-sm font-semibold text-ink transition-colors hover:bg-neon ${focusRing}`
            : navClassName
        }
        onClick={onNavigate}
      >
        Đăng nhập
      </NavLink>
    </>
  )
}

function SiteHeader() {
  const [menuOpen, setMenuOpen] = useState(false)

  return (
    <header className="sticky top-0 z-[45] border-b border-line bg-white">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 md:px-6">
        <Link
          to="/"
          className={`shrink-0 ${focusRing}`}
          aria-label="DatSellerShop — Trang chủ"
          onClick={() => setMenuOpen(false)}
        >
          <BrandLogo />
        </Link>

        <HeaderSearch className="hidden w-full max-w-xs lg:block xl:max-w-sm" />

        <nav className="hidden shrink-0 items-center justify-end gap-1 md:flex" aria-label="Chính">
          {links.map((link) => (
            <NavLink key={link.to} to={link.to} end={link.end} className={navClassName}>
              {link.label}
            </NavLink>
          ))}
          <CartLink onNavigate={() => setMenuOpen(false)} />
          <WishlistLink onNavigate={() => setMenuOpen(false)} />
          <AuthActions onNavigate={() => setMenuOpen(false)} variant="dropdown" />
        </nav>

        <button
          type="button"
          className={`min-h-11 rounded-sm px-3 text-sm font-medium text-ink md:hidden ${focusRing}`}
          aria-expanded={menuOpen}
          aria-controls="mobile-nav"
          onClick={() => setMenuOpen((open) => !open)}
        >
          {menuOpen ? 'Đóng' : 'Menu'}
        </button>
      </div>

      <div className="border-t border-line px-4 py-2 lg:hidden">
        <HeaderSearch onNavigate={() => setMenuOpen(false)} />
      </div>

      {menuOpen ? (
        <nav
          id="mobile-nav"
          className="space-y-1 border-t border-line px-4 py-3 md:hidden"
          aria-label="Di động"
        >
          {links.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.end}
              className={navClassName}
              onClick={() => setMenuOpen(false)}
            >
              {link.label}
            </NavLink>
          ))}
          <CartLink onNavigate={() => setMenuOpen(false)} />
          <WishlistLink onNavigate={() => setMenuOpen(false)} />
          <AuthActions onNavigate={() => setMenuOpen(false)} variant="inline" />
        </nav>
      ) : null}
    </header>
  )
}

export default SiteHeader
