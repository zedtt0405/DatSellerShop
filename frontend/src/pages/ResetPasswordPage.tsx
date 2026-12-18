import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import {
  passwordResetErrorMessage,
  resetPasswordWithToken,
  validateNewPassword,
} from '../api/passwordReset.ts'
import { useAuth } from '../auth/auth-context.ts'
import AuthShell from '../components/auth/AuthShell.tsx'
import PasswordInput from '../components/PasswordInput.tsx'

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'

/** Read the token once, then drop it from the address bar so it does not stay in history or leak via Referer. */
function readTokenOnce(): string {
  return new URLSearchParams(window.location.search).get('token')?.trim() ?? ''
}

function ResetPasswordPage() {
  const navigate = useNavigate()
  const { user, logout } = useAuth()
  const [token] = useState(readTokenOnce)
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (window.location.search) window.history.replaceState(null, '', window.location.pathname)
  }, [])

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return
    const problem = validateNewPassword(password, confirm)
    if (problem) {
      setError(problem)
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      await resetPasswordWithToken(token, password)
      if (user) logout()
      navigate('/login', { replace: true, state: { resetSuccess: true } })
    } catch (caught) {
      setError(passwordResetErrorMessage(caught))
      setSubmitting(false)
    }
  }

  if (token.length < 20) {
    return (
      <AuthShell
        eyebrow="Khôi phục truy cập"
        title="Đặt lại mật khẩu"
        subtitle="Liên kết không hợp lệ hoặc thiếu mã. Hãy mở đúng liên kết trong email."
      >
        <p className="border border-sun bg-sun/40 px-3.5 py-2.5 text-sm text-ink" role="alert">
          Liên kết không hợp lệ hoặc thiếu mã. Hãy mở đúng liên kết trong email, hoặc yêu cầu liên kết mới.
        </p>
        <Link
          to="/forgot-password"
          className={`mt-6 inline-flex min-h-11 items-center text-sm font-semibold text-ink underline ${focusRing}`}
        >
          Yêu cầu liên kết mới
        </Link>
      </AuthShell>
    )
  }

  return (
    <AuthShell
      eyebrow="Khôi phục truy cập"
      title="Đặt lại mật khẩu"
      subtitle="Mật khẩu mới cần 8–72 ký tự. Sau khi đổi, mọi phiên đăng nhập cũ sẽ bị đăng xuất."
    >
      <h2 className="text-xl font-semibold text-ink">Thiết lập mật khẩu mới</h2>
      <form className="mt-6 space-y-4" onSubmit={onSubmit} noValidate>
        <label className="block text-xs font-semibold text-ink">
          Mật khẩu mới
          <PasswordInput
            name="newPassword"
            autoComplete="new-password"
            value={password}
            maxLength={72}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
        </label>
        <label className="block text-xs font-semibold text-ink">
          Xác nhận mật khẩu mới
          <PasswordInput
            name="confirmPassword"
            autoComplete="new-password"
            value={confirm}
            maxLength={72}
            onChange={(event) => setConfirm(event.target.value)}
            required
          />
        </label>
        {error ? (
          <p className="border border-sun bg-sun/40 px-3.5 py-2.5 text-sm text-ink" role="alert">
            {error}
          </p>
        ) : null}
        <button
          type="submit"
          className={`inline-flex min-h-11 w-full items-center justify-center bg-neon px-4 text-sm font-semibold text-ink disabled:cursor-not-allowed disabled:opacity-60 ${focusRing}`}
          disabled={submitting}
        >
          {submitting ? 'Đang lưu...' : 'Đặt mật khẩu mới'}
        </button>
      </form>
      <p className="mt-6 border-t border-line pt-5 text-sm text-ash">
        Đã nhớ mật khẩu?{' '}
        <Link to="/login" className={`font-semibold text-ink underline ${focusRing}`}>
          Quay lại đăng nhập
        </Link>
      </p>
    </AuthShell>
  )
}

export default ResetPasswordPage
