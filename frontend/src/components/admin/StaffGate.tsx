import type { ReactNode } from 'react'
import { hasAdminOrStaffRole } from '../../api/admin.ts'
import { useAuth } from '../../auth/auth-context.ts'

/** Role check for feature pages nested under AdminLayout (backend still enforces). */
function StaffGate({ title, children }: { title: string; children: (userId: number) => ReactNode }) {
  const { user, isInitializing } = useAuth()

  if (isInitializing || !user) {
    return (
      <section className="py-6">
        <p className="text-sm text-ash">{isInitializing ? 'Đang kiểm tra phiên...' : 'Đang tải...'}</p>
      </section>
    )
  }

  if (!hasAdminOrStaffRole(user.roles)) {
    return (
      <section className="py-6">
        <h1 className="text-2xl font-semibold tracking-tight text-ink">{title}</h1>
        <p className="mt-3 max-w-xl text-sm leading-6 text-ash">Trang này dành cho tài khoản ADMIN hoặc STAFF.</p>
      </section>
    )
  }

  return <>{children(user.id)}</>
}

export default StaffGate
