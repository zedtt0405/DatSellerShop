import { useState, type FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router'
import { authErrorMessage, changePassword, requiresPasswordChange } from '../api/auth.ts'
import { useAuth } from '../auth/auth-context.ts'
import AuthShell from '../components/auth/AuthShell.tsx'
import PasswordInput from '../components/PasswordInput.tsx'

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'

function ChangePasswordPage() {
  const { user, isInitializing, getAccessToken, logout, expireSession } = useAuth()
  const navigate = useNavigate()
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return

    if (!currentPassword) {
      setError('Vui lòng nhập mật khẩu tạm hiện tại.')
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

    const token = getAccessToken()
    if (!token) {
      navigate('/login', { replace: true })
      return
    }

    setSubmitting(true)
    setError(null)
    try {
      await changePassword(token, currentPassword, newPassword)
      // Temporary-password JWTs are restricted; clear the client token and require a fresh login.
      logout()
      navigate('/login', { replace: true, state: { passwordChanged: true } })
    } catch (caught) {
      if (
        caught &&
        typeof caught === 'object' &&
        'status' in caught &&
        caught.status === 401 &&
        getAccessToken() === token
      ) {
        expireSession(token)
        navigate('/login', { replace: true })
        return
      }
      setError(authErrorMessage(caught, 'Không đổi được mật khẩu.'))
      setSubmitting(false)
    }
  }

  if (isInitializing) {
    return (
      <div className="flex min-h-svh items-center justify-center bg-white px-4">
        <p className="text-sm text-ash">Đang kiểm tra phiên...</p>
      </div>
    )
  }

  if (!user) {
    return <Navigate to="/login" replace />
  }

  if (!requiresPasswordChange(user)) {
    return <Navigate to="/" replace />
  }

  return (
    <div className="flex min-h-svh flex-col bg-white text-ink">
      <AuthShell
        eyebrow="Bảo mật tài khoản"
        title="Đổi mật khẩu tạm"
        subtitle="Tài khoản đang dùng mật khẩu tạm do quản trị viên cấp. Hãy đặt mật khẩu mới trước khi tiếp tục."
      >
        <h2 className="text-xl font-semibold text-ink">Thiết lập mật khẩu mới</h2>
        <p className="mt-2 text-sm leading-6 text-ash">
          Đăng nhập với tên <span className="font-semibold text-ink">{user.username}</span>. Sau khi đổi thành công, bạn
          sẽ đăng nhập lại bằng mật khẩu mới.
        </p>

        <form className="mt-6 space-y-4" onSubmit={(event) => void onSubmit(event)} noValidate>
          <label className="block text-xs font-semibold text-ink">
            Mật khẩu tạm hiện tại
            <PasswordInput
              name="currentPassword"
              autoComplete="current-password"
              value={currentPassword}
              maxLength={72}
              onChange={(event) => setCurrentPassword(event.target.value)}
              required
            />
          </label>
          <label className="block text-xs font-semibold text-ink">
            Mật khẩu mới
            <PasswordInput
              name="newPassword"
              autoComplete="new-password"
              value={newPassword}
              maxLength={72}
              onChange={(event) => setNewPassword(event.target.value)}
              required
            />
          </label>
          <label className="block text-xs font-semibold text-ink">
            Xác nhận mật khẩu mới
            <PasswordInput
              name="confirmPassword"
              autoComplete="new-password"
              value={confirmPassword}
              maxLength={72}
              onChange={(event) => setConfirmPassword(event.target.value)}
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
            className={`inline-flex min-h-11 w-full items-center justify-center bg-neon px-4 text-sm font-semibold text-ink hover:bg-neon/80 disabled:cursor-not-allowed disabled:opacity-60 ${focusRing}`}
            disabled={submitting}
          >
            {submitting ? 'Đang lưu...' : 'Đổi mật khẩu và đăng nhập lại'}
          </button>
        </form>

        <p className="mt-6 border-t border-line pt-5 text-sm text-ash">
          Không phải bạn?{' '}
          <button
            type="button"
            className={`font-semibold text-ink underline ${focusRing}`}
            onClick={() => {
              logout()
              navigate('/login', { replace: true })
            }}
          >
            Đăng xuất
          </button>
        </p>
      </AuthShell>
    </div>
  )
}

export default ChangePasswordPage
