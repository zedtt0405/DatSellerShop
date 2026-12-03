import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { authErrorMessage, validateRegister } from '../api/auth.ts'
import { useAuth } from '../auth/auth-context.ts'
import AuthShell from '../components/auth/AuthShell.tsx'
import PasswordInput from '../components/PasswordInput.tsx'

const fieldClass =
  'mt-1.5 min-h-11 w-full border border-line bg-white px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'
const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'

function RegisterPage() {
  const { register, user, isInitializing } = useAuth()
  const navigate = useNavigate()
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [phoneNumber, setPhoneNumber] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) {
      return
    }
    const input = { username, email, password, fullName, phoneNumber }
    const validation = validateRegister(input)
    if (validation) {
      setError(validation)
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      await register(input)
      navigate('/login', { replace: true, state: { registered: true } })
    } catch (caught) {
      setError(authErrorMessage(caught, 'Không đăng ký được.'))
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
    return (
      <AuthShell eyebrow="Tài khoản" title="Đăng ký" subtitle="Phiên đăng nhập của bạn hiện đang hoạt động.">
        <p className="text-sm leading-6 text-ink">
          Bạn đã đăng nhập với tên <span className="font-semibold">{user.fullName}</span>.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link to="/" className={`inline-flex min-h-11 items-center bg-neon px-5 text-sm font-semibold text-ink ${focusRing}`}>
            Về trang chủ
          </Link>
        </div>
      </AuthShell>
    )
  }

  return (
    <AuthShell
      eyebrow="Thành viên mới"
      title="Tạo tài khoản"
      subtitle="Đăng ký tài khoản khách hàng để lưu sản phẩm yêu thích, đặt hàng nhanh và theo dõi vận chuyển."
    >
      <h2 className="text-xl font-semibold text-ink">Thông tin đăng ký</h2>
      <form className="mt-5 space-y-4" onSubmit={onSubmit} noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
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
          <label className="block text-xs font-semibold text-ink">
            Họ và tên
            <input
              className={fieldClass}
              name="fullName"
              autoComplete="name"
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
              maxLength={100}
              required
            />
          </label>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-xs font-semibold text-ink">
            Email
            <input
              className={fieldClass}
              name="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              maxLength={100}
              required
            />
          </label>
          <label className="block text-xs font-semibold text-ink">
            Số điện thoại (tùy chọn)
            <input
              className={fieldClass}
              name="phoneNumber"
              autoComplete="tel"
              value={phoneNumber}
              onChange={(event) => setPhoneNumber(event.target.value)}
              maxLength={20}
            />
          </label>
        </div>

        <label className="block text-xs font-semibold text-ink">
          Mật khẩu
          <PasswordInput
            name="password"
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            maxLength={72}
            required
          />
        </label>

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
          {submitting ? 'Đang đăng ký...' : 'Đăng ký tài khoản'}
        </button>
      </form>

      <p className="mt-6 border-t border-line pt-5 text-sm text-ash">
        Đã có tài khoản?{' '}
        <Link to="/login" className={`font-semibold text-ink underline ${focusRing}`}>
          Đăng nhập
        </Link>
      </p>
    </AuthShell>
  )
}

export default RegisterPage
