import type { ReactNode } from 'react'
import { Link } from 'react-router'

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neon'

type AuthShellProps = {
  eyebrow: string
  title: string
  subtitle: string
  children: ReactNode
}

function AuthShell({ eyebrow, title, subtitle, children }: AuthShellProps) {
  return (
    <section className="mx-auto max-w-5xl px-4 py-10 md:px-6 md:py-16">
      <div className="grid overflow-hidden border border-ink bg-white lg:grid-cols-12">
        {/* Brand Panel */}
        <div className="flex flex-col justify-between bg-ink p-6 text-white md:p-8 lg:col-span-5">
          <div>
            <Link to="/" className={`inline-flex items-center ${focusRing}`}>
              <span className="text-lg font-bold tracking-tight text-white">
                DatSeller<span className="bg-neon px-1 text-ink">Shop</span>
              </span>
            </Link>

            <p className="mt-8 text-xs font-semibold uppercase tracking-widest text-neon">{eyebrow}</p>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-white md:text-3xl">{title}</h1>
            <p className="mt-3 text-sm leading-6 text-white/75">{subtitle}</p>
          </div>

          <ul className="mt-8 space-y-2.5 border-t border-white/15 pt-6 text-xs text-white/80">
            <li className="flex items-center gap-2">
              <span className="h-1.5 w-1.5 bg-neon" aria-hidden="true" />
              Thử đồ trực tuyến bằng AI trước khi đặt mua
            </li>
            <li className="flex items-center gap-2">
              <span className="h-1.5 w-1.5 bg-neon" aria-hidden="true" />
              Thanh toán linh hoạt qua COD và cổng VNPay
            </li>
            <li className="flex items-center gap-2">
              <span className="h-1.5 w-1.5 bg-neon" aria-hidden="true" />
              Theo dõi đơn hàng và quản lý sổ địa chỉ tiện lợi
            </li>
          </ul>
        </div>

        {/* Form Panel */}
        <div className="p-6 md:p-8 lg:col-span-7">{children}</div>
      </div>
    </section>
  )
}

export default AuthShell
