import type { ReactNode } from 'react'
import { hasAdminOnlyRole } from '../../api/admin.ts'
import { useAuth } from '../../auth/auth-context.ts'

/** ADMIN-only feature pages; STAFF sees a read-only notice. */
function AdminOnly({ title, children }: { title: string; children: ReactNode }) {
  const { user } = useAuth()
  if (!hasAdminOnlyRole(user?.roles)) {
    return (
      <section className="py-6">
        <h1 className="text-2xl font-semibold tracking-tight text-ink">{title}</h1>
        <p className="mt-3 text-sm text-ash">Chức năng này chỉ dành cho tài khoản ADMIN.</p>
      </section>
    )
  }
  return <>{children}</>
}

export default AdminOnly
