import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import { hasAdminOrStaffRole } from '../api/admin.ts'
import { authErrorMessage, requiresPasswordChange, validateLogin } from '../api/auth.ts'
import { useAuth } from '../auth/auth-context.ts'
import AuthShell from '../components/auth/AuthShell.tsx'
import PasswordInput from '../components/PasswordInput.tsx'

const fieldClass =
  'mt-1.5 min-h-11 w-full border border-line bg-white px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'
const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'

type LoginLocationState = {
  from?: string
  registered?: boolean
  resetSuccess?: boolean
  passwordChanged?: boolean
}

function safeNext(from: unknown): string {
  if (typeof from !== 'string' || !from.startsWith('/') || from.startsWith('//')) {
    return '/'
  }
  if (from.startsWith('/login') || from.startsWith('/register')) {
    return '/'
  }
  return from
}

function LoginPage() {
  const { login, user, isInitializing } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const state = (location.state ?? null) as LoginLocationState | null
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) {
      return
    }
    const validation = validateLogin(username, password)
    if (validation) {
      setError(validation)
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      const loggedInUser = await login(username, password)
      if (requiresPasswordChange(loggedInUser)) {
        navigate('/change-password', { replace: true })
        return
      }
      const fallbackRoute = hasAdminOrStaffRole(loggedInUser.roles) ? '/admin' : '/'
      const target = state?.from ? safeNext(state.from) : fallbackRoute
      navigate(target, { replace: true })
    } catch (caught) {
      setError(authErrorMessage(caught, 'Không đăng nhập được.'))
    } finally {
      setSubmitting(false)
    }
  }

  if (isInitializing) {
    return (
      <section className="mx-auto max-w-5xl px-4 py-12 md:px-6">
        <div className="border border-line p-8 text-center">
          <p className="text-sm text-ash">Đang kiểm tra phiên...</p>
        </div>
      </section>
    )
  }

  if (user) {
    if (requiresPasswordChange(user)) {
      return <Navigate to="/change-password" replace />
    }
    return (
      <AuthShell eyebrow="Tài khoản" title="Đăng nhập" subtitle="Phiên đăng nhập của bạn hiện đang hoạt động.">
        <p className="text-sm leading-6 text-ink">
          Bạn đã đăng nhập với tên <span className="font-semibold">{user.fullName}</span>.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          {hasAdminOrStaffRole(user.roles) ? (
            <Link to="/admin" className={`inline-flex min-h-11 items-center bg-neon px-5 text-sm font-semibold text-ink ${focusRing}`}>
              Vào trang quản trị
            </Link>
          ) : null}
          <Link to="/" className={`inline-flex min-h-11 items-center border border-ink px-5 text-sm font-semibold text-ink ${focusRing}`}>
            Về trang chủ
          </Link>
          <Link to="/profile" className={`inline-flex min-h-11 items-center border border-ink px-5 text-sm font-semibold text-ink ${focusRing}`}>
            Hồ sơ tài khoản
          </Link>
        </div>
      </AuthShell>
    )
  }

  return (
    <AuthShell
      eyebrow="Chào mừng trở lại"
      title="Đăng nhập"
      subtitle="Đăng nhập bằng tài khoản DatSellerShop để tiếp tục mua sắm và theo dõi đơn hàng."
    >
      <h2 className="text-xl font-semibold text-ink">Thông tin đăng nhập</h2>

      {state?.registered ? (
        <p className="mt-4 border border-ink bg-neon/25 px-3.5 py-2.5 text-sm text-ink" role="status">
          Đăng ký thành công. Hãy đăng nhập để tiếp tục.
        </p>
      ) : null}

      {state?.resetSuccess ? (
        <p className="mt-4 border border-ink bg-neon/25 px-3.5 py-2.5 text-sm text-ink" role="status">
          Đặt lại mật khẩu thành công. Hãy đăng nhập bằng mật khẩu mới.
        </p>
      ) : null}

      {state?.passwordChanged ? (
        <p className="mt-4 border border-ink bg-neon/25 px-3.5 py-2.5 text-sm text-ink" role="status">
          Đổi mật khẩu thành công. Hãy đăng nhập bằng mật khẩu mới.
        </p>
      ) : null}

      <form className="mt-6 space-y-4" onSubmit={onSubmit} noValidate>
        <label className="block text-xs font-semibold text-ink">
          Tên đăng nhập
          <input
            className={fieldClass}
            name="username"
            autoComplete="username"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            maxLength={50}
            required
          />
        </label>
        <div>
          <div className="flex items-center justify-between">
            <label htmlFor="login-password" className="text-xs font-semibold text-ink">
              Mật khẩu
            </label>
            <Link to="/forgot-password" className={`text-xs font-semibold text-ink underline hover:text-ash ${focusRing}`}>
              Quên mật khẩu?
            </Link>
          </div>
          <PasswordInput
            id="login-password"
            name="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            maxLength={72}
            required
          />
        </div>
        {error ? (
          <p className="border border-ink bg-sun/40 px-3.5 py-2.5 text-xs font-medium text-ink" role="alert">
            {error}
          </p>
        ) : null}
        <button
          type="submit"
          className={`inline-flex min-h-11 w-full items-center justify-center bg-neon px-4 text-sm font-semibold text-ink hover:bg-neon/80 disabled:cursor-not-allowed disabled:opacity-60 ${focusRing}`}
          disabled={submitting}
        >
          {submitting ? 'Đang đăng nhập...' : 'Đăng nhập'}
        </button>
      </form>

      <p className="mt-6 border-t border-line pt-5 text-sm text-ash">
        Chưa có tài khoản?{' '}
        <Link to="/register" className={`font-semibold text-ink underline ${focusRing}`}>
          Đăng ký ngay
        </Link>
      </p>
    </AuthShell>
  )
}

export default LoginPage
