import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { authErrorMessage, forgotPassword, resetPassword } from '../api/auth.ts'
import AuthShell from '../components/auth/AuthShell.tsx'
import PasswordInput from '../components/PasswordInput.tsx'

const fieldClass =
  'mt-1.5 min-h-11 w-full border border-line bg-white px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'
const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'

function ForgotPasswordPage() {
  const navigate = useNavigate()
  const [step, setStep] = useState<'email' | 'reset'>('email')
  const [email, setEmail] = useState('')
  const [otp, setOtp] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)

  async function handleSendOtp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return
    const trimmed = email.trim()
    if (!trimmed || !trimmed.includes('@')) {
      setError('Vui lòng nhập địa chỉ email hợp lệ.')
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      const msg = await forgotPassword(trimmed)
      setInfo(msg)
      setStep('reset')
    } catch (caught) {
      setError(authErrorMessage(caught, 'Không gửi được mã xác thực.'))
    } finally {
      setSubmitting(false)
    }
  }

  async function handleReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return
    if (!/^[0-9]{6}$/.test(otp.trim())) {
      setError('Mã OTP phải gồm đúng 6 chữ số.')
      return
    }
    if (newPassword.length < 6 || newPassword.length > 72) {
      setError('Mật khẩu mới cần từ 6 đến 72 ký tự.')
      return
    }
    if (newPassword !== confirmPassword) {
      setError('Xác nhận mật khẩu mới chưa khớp.')
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      await resetPassword(email.trim(), otp.trim(), newPassword)
      navigate('/login', { replace: true, state: { resetSuccess: true } })
    } catch (caught) {
      setError(authErrorMessage(caught, 'Không đặt lại được mật khẩu.'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthShell
      eyebrow="Khôi phục truy cập"
      title="Quên mật khẩu"
      subtitle={
        step === 'email'
          ? 'Nhập email tài khoản để nhận mã xác thực 6 chữ số qua hộp thư.'
          : `Nhập mã OTP đã gửi tới ${email.trim()} và thiết lập mật khẩu mới.`
      }
    >
      <h2 className="text-xl font-semibold text-ink">
        {step === 'email' ? 'Xác nhận email tài khoản' : 'Đặt lại mật khẩu mới'}
      </h2>

      {info ? (
        <p className="mt-4 border border-ink bg-neon/25 px-3.5 py-2.5 text-sm text-ink" role="status">
          {info}
        </p>
      ) : null}

      {step === 'email' ? (
        <form className="mt-6 space-y-4" onSubmit={(e) => void handleSendOtp(e)} noValidate>
          <label className="block text-xs font-semibold text-ink">
            Email đăng ký
            <input
              type="email"
              className={fieldClass}
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              maxLength={120}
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
            disabled={submitting}
            className={`inline-flex min-h-11 w-full items-center justify-center bg-neon px-4 text-sm font-semibold text-ink hover:bg-neon/80 disabled:opacity-60 ${focusRing}`}
          >
            {submitting ? 'Đang gửi mã...' : 'Gửi mã xác thực'}
          </button>
        </form>
      ) : (
        <form className="mt-6 space-y-4" onSubmit={(e) => void handleReset(e)} noValidate>
          <label className="block text-xs font-semibold text-ink">
            Mã xác thực (6 chữ số)
            <input
              inputMode="numeric"
              className={fieldClass}
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/[^\d]/g, '').slice(0, 6))}
              placeholder="123456"
              maxLength={6}
              required
            />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-xs font-semibold text-ink">
              Mật khẩu mới
              <PasswordInput
                name="newPassword"
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                maxLength={72}
                required
              />
            </label>
            <label className="block text-xs font-semibold text-ink">
              Xác nhận mật khẩu mới
              <PasswordInput
                name="confirmPassword"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                maxLength={72}
                required
              />
            </label>
          </div>
          {error ? (
            <p className="border border-ink bg-sun/40 px-3.5 py-2.5 text-xs font-medium text-ink" role="alert">
              {error}
            </p>
          ) : null}
          <button
            type="submit"
            disabled={submitting}
            className={`inline-flex min-h-11 w-full items-center justify-center bg-neon px-4 text-sm font-semibold text-ink hover:bg-neon/80 disabled:opacity-60 ${focusRing}`}
          >
            {submitting ? 'Đang xử lý...' : 'Đặt lại mật khẩu'}
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => {
              setStep('email')
              setError(null)
              setInfo(null)
            }}
            className={`inline-flex min-h-10 w-full items-center justify-center border border-ink px-4 text-xs font-semibold text-ink hover:bg-neutral-100 ${focusRing}`}
          >
            Gửi lại mã hoặc đổi email
          </button>
        </form>
      )}

      <p className="mt-6 border-t border-line pt-5 text-sm text-ash">
        Đã nhớ mật khẩu?{' '}
        <Link to="/login" className={`font-semibold text-ink underline ${focusRing}`}>
          Quay lại đăng nhập
        </Link>
      </p>
    </AuthShell>
  )
}

export default ForgotPasswordPage
