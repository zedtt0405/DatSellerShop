import type { ReactNode } from 'react'
import { Navigate } from 'react-router'
import { requiresPasswordChange } from '../../api/auth.ts'
import { useAuth } from '../../auth/auth-context.ts'

/** Redirects forced password-change sessions away from the rest of the app. */
function MustChangePasswordGate({ children }: { children: ReactNode }) {
  const { user } = useAuth()

  if (requiresPasswordChange(user)) {
    return <Navigate to="/change-password" replace />
  }

  return children
}

export default MustChangePasswordGate
