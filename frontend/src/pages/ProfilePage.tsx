import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { authErrorMessage, changePassword } from '../api/auth.ts'
import {
  AccountApiError,
  accountErrorMessage,
  getProfile,
  updateProfile,
  validateProfile,
  type ProfileResponse,
} from '../api/account.ts'
import { useAuth } from '../auth/auth-context.ts'
import AccountShell from '../components/account/AccountShell.tsx'
import PasswordInput from '../components/PasswordInput.tsx'

const fieldClass =
  'mt-1.5 min-h-11 w-full border border-line bg-white px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'
const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'

const statusLabel: Record<string, string> = {
  ACTIVE: 'Đang hoạt động',
  INACTIVE: 'Ngừng hoạt động',
  BLOCKED: 'Bị khóa',
}

const roleLabel: Record<string, string> = {
  CUSTOMER: 'Khách hàng',
  STAFF: 'Nhân viên',
  ADMIN: 'Quản trị viên',
}

function ProfilePage() {
  const { user, isInitializing } = useAuth()
  const navigate = useNavigate()

  useEffect(() => {
    if (isInitializing || user) {
      return
    }
    const timer = window.setTimeout(() => {
      if (window.location.pathname === '/profile') {
        navigate('/login', { replace: true, state: { from: '/profile' } })
      }
    }, 0)
    return () => window.clearTimeout(timer)
  }, [isInitializing, user, navigate])

  if (isInitializing) {
    return (
      <section className="mx-auto max-w-6xl px-4 py-12 md:px-6">
        <div className="border border-line p-8 text-center">
          <p className="text-sm text-ash">Đang kiểm tra phiên...</p>
        </div>
      </section>
    )
  }

  if (!user) {
    return (
      <section className="mx-auto max-w-6xl px-4 py-12 md:px-6">
        <div className="border border-line p-8 text-center">
          <p className="text-sm text-ash">Đang chuyển đến trang đăng nhập...</p>
        </div>
      </section>
    )
  }

  return <ProfileEditor key={user.id} />
}

function ProfileEditor() {
  const { getAccessToken, expireSession, syncAccount } = useAuth()
  const [profile, setProfile] = useState<ProfileResponse | null>(null)
  const [fullName, setFullName] = useState('')
  const [phoneNumber, setPhoneNumber] = useState('')
  const [phase, setPhase] = useState<'loading' | 'ready' | 'error'>('loading')
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const requestSeq = useRef(0)
  const hasProfile = useRef(false)

  useEffect(() => {
    const token = getAccessToken()
    if (!token) {
      return
    }
    const seq = ++requestSeq.current
    const controller = new AbortController()
    let active = true
    if (!hasProfile.current) {
      setPhase('loading')
    }
    void getProfile(token, controller.signal)
      .then((next) => {
        if (!active || seq !== requestSeq.current || getAccessToken() !== token) {
          return
        }
        hasProfile.current = true
        setProfile(next)
        setFullName(next.fullName)
        setPhoneNumber(next.phoneNumber ?? '')
        setPhase('ready')
        setError(null)
        syncAccount({ fullName: next.fullName, phoneNumber: next.phoneNumber })
      })
      .catch((caught: unknown) => {
        if (!active || seq !== requestSeq.current || isAbort(caught)) {
          return
        }
        if (caught instanceof AccountApiError && caught.status === 401 && getAccessToken() === token) {
          expireSession(token)
        }
        setError(accountErrorMessage(caught, 'Không tải được thông tin tài khoản.'))
        if (!hasProfile.current) {
          setProfile(null)
          setPhase('error')
        }
      })
    return () => {
      active = false
      controller.abort()
    }
  }, [expireSession, getAccessToken, reloadKey, syncAccount])

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting || !profile) {
      return
    }
    const validation = validateProfile({ fullName, phoneNumber })
    if (validation) {
      setSuccess(null)
      setError(validation)
      return
    }
    const token = getAccessToken()
    if (!token) {
      return
    }
    const seq = ++requestSeq.current
    setSubmitting(true)
    setError(null)
    setSuccess(null)
    try {
      const next = await updateProfile(token, { fullName, phoneNumber })
      if (seq !== requestSeq.current || getAccessToken() !== token) {
        return
      }
      setProfile(next)
      setFullName(next.fullName)
      setPhoneNumber(next.phoneNumber ?? '')
      syncAccount({ fullName: next.fullName, phoneNumber: next.phoneNumber })
      setSuccess('Đã cập nhật thông tin tài khoản.')
    } catch (caught) {
      if (caught instanceof AccountApiError && caught.status === 401 && getAccessToken() === token) {
        expireSession(token)
      }
      setError(accountErrorMessage(caught, 'Không cập nhật được thông tin tài khoản.'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AccountShell
      activeTab="profile"
      title="Hồ sơ tài khoản"
    >
      {phase === 'loading' ? (
        <div className="border border-line bg-white p-8 text-center">
          <p className="text-sm text-ash">Đang tải thông tin tài khoản...</p>
        </div>
      ) : null}

      {phase === 'error' ? (
        <div className="border border-ink bg-sun/30 p-6" role="alert">
          <p className="text-sm text-ink">{error ?? 'Chưa tải được thông tin tài khoản.'}</p>
          <button
            type="button"
            className={`mt-4 inline-flex min-h-10 items-center bg-neon px-5 text-xs font-semibold text-ink hover:bg-neon/80 ${focusRing}`}
            onClick={() => {
              setPhase('loading')
              setError(null)
              setReloadKey((current) => current + 1)
            }}
          >
            Thử lại
          </button>
        </div>
      ) : null}

      {phase === 'ready' && profile ? (
        <div className="space-y-6">
          {/* Account Info Summary Card */}
          <div className="border border-line bg-neutral-50/70 p-5 md:p-6">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-ash">Thông tin định danh</h2>
            <dl className="mt-4 grid gap-4 sm:grid-cols-2">
              <Info label="Tên đăng nhập" value={profile.username} />
              <Info label="Email" value={profile.email} />
              <Info
                label="Trạng thái"
                value={statusLabel[profile.status] ?? profile.status}
                badge={profile.status === 'ACTIVE'}
              />
              <Info label="Vai trò" value={profile.roles.map((role) => roleLabel[role] ?? role).join(', ')} />
            </dl>
          </div>

          {/* Update Profile Form Card */}
          <form className="border border-ink bg-white p-5 md:p-6" onSubmit={onSubmit} noValidate>
            <h2 className="border-b border-line pb-3 text-base font-semibold text-ink md:text-lg">
              Cập nhật thông tin cá nhân
            </h2>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <label className="block text-xs font-semibold text-ink">
                Họ và tên
                <input
                  className={fieldClass}
                  name="fullName"
                  autoComplete="name"
                  value={fullName}
                  maxLength={100}
                  required
                  onChange={(event) => {
                    setFullName(event.target.value)
                    setSuccess(null)
                  }}
                />
              </label>

              <label className="block text-xs font-semibold text-ink">
                Số điện thoại
                <input
                  className={fieldClass}
                  name="phoneNumber"
                  autoComplete="tel"
                  inputMode="tel"
                  placeholder="0901234567"
                  value={phoneNumber}
                  maxLength={20}
                  onChange={(event) => {
                    setPhoneNumber(event.target.value)
                    setSuccess(null)
                  }}
                />
              </label>
            </div>

            <p className="mt-3 text-xs leading-5 text-ash">
              Số điện thoại có thể để trống. Nếu nhập, dùng 8–20 ký tự gồm số, dấu cộng, gạch ngang hoặc khoảng trắng.
            </p>

            {error ? (
              <p className="mt-4 border border-ink bg-sun/40 px-3.5 py-2.5 text-xs font-medium text-ink" role="alert">
                {error}
              </p>
            ) : null}

            {success ? (
              <p className="mt-4 border border-ink bg-neon/25 px-3.5 py-2.5 text-xs font-medium text-ink" role="status">
                {success}
              </p>
            ) : null}

            <div className="mt-5">
              <button
                type="submit"
                className={`inline-flex min-h-11 items-center bg-neon px-6 text-sm font-semibold text-ink transition-colors hover:bg-neon/80 disabled:cursor-not-allowed disabled:opacity-60 ${focusRing}`}
                disabled={submitting}
              >
                {submitting ? 'Đang lưu...' : 'Lưu thay đổi'}
              </button>
            </div>
          </form>

          {/* Change Password Card */}
          <ChangePasswordCard />
        </div>
      ) : null}
    </AccountShell>
  )
}

function ChangePasswordCard() {
  const { getAccessToken, expireSession } = useAuth()
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return
    if (!currentPassword) {
      setError('Vui lòng nhập mật khẩu hiện tại.')
      setSuccess(null)
      return
    }
    if (newPassword.length < 6 || newPassword.length > 72) {
      setError('Mật khẩu mới cần từ 6 đến 72 ký tự.')
      setSuccess(null)
      return
    }
    if (newPassword !== confirmPassword) {
      setError('Xác nhận mật khẩu mới chưa khớp.')
      setSuccess(null)
      return
    }
    const token = getAccessToken()
    if (!token) return
    setSubmitting(true)
    setError(null)
    setSuccess(null)
    try {
      const msg = await changePassword(token, currentPassword, newPassword)
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setSuccess(msg)
    } catch (caught) {
      if (caught && typeof caught === 'object' && 'status' in caught && caught.status === 401 && getAccessToken() === token) {
        expireSession(token)
      }
      setError(authErrorMessage(caught, 'Không đổi được mật khẩu.'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form className="border border-ink bg-white p-5 md:p-6" onSubmit={(e) => void onSubmit(e)} noValidate>
      <h2 className="border-b border-line pb-3 text-base font-semibold text-ink md:text-lg">
        Đổi mật khẩu
      </h2>
      <div className="mt-5 grid gap-4 sm:grid-cols-3">
        <label className="block text-xs font-semibold text-ink">
          Mật khẩu hiện tại
          <PasswordInput
            name="currentPassword"
            autoComplete="current-password"
            value={currentPassword}
            maxLength={72}
            onChange={(e) => {
              setCurrentPassword(e.target.value)
              setSuccess(null)
            }}
          />
        </label>
        <label className="block text-xs font-semibold text-ink">
          Mật khẩu mới
          <PasswordInput
            name="newPassword"
            autoComplete="new-password"
            value={newPassword}
            maxLength={72}
            onChange={(e) => {
              setNewPassword(e.target.value)
              setSuccess(null)
            }}
          />
        </label>
        <label className="block text-xs font-semibold text-ink">
          Xác nhận mật khẩu mới
          <PasswordInput
            name="confirmPassword"
            autoComplete="new-password"
            value={confirmPassword}
            maxLength={72}
            onChange={(e) => {
              setConfirmPassword(e.target.value)
              setSuccess(null)
            }}
          />
        </label>
      </div>
      {error ? (
        <p className="mt-4 border border-ink bg-sun/40 px-3.5 py-2.5 text-xs font-medium text-ink" role="alert">
          {error}
        </p>
      ) : null}
      {success ? (
        <p className="mt-4 border border-ink bg-neon/25 px-3.5 py-2.5 text-xs font-medium text-ink" role="status">
          {success}
        </p>
      ) : null}
      <div className="mt-5">
        <button
          type="submit"
          disabled={submitting}
          className={`inline-flex min-h-11 items-center border border-ink bg-white px-6 text-sm font-semibold text-ink transition-colors hover:bg-neon disabled:cursor-not-allowed disabled:opacity-60 ${focusRing}`}
        >
          {submitting ? 'Đang cập nhật...' : 'Đổi mật khẩu'}
        </button>
      </div>
    </form>
  )
}

function Info({ label, value, badge = false }: { label: string; value: string; badge?: boolean }) {
  return (
    <div className="border border-line bg-white p-3.5">
      <dt className="text-xs font-medium text-ash">{label}</dt>
      <dd className="mt-1 flex items-center gap-2 text-sm font-semibold break-all text-ink">
        {badge ? <span className="h-2 w-2 shrink-0 rounded-full bg-neon ring-1 ring-ink" aria-hidden="true" /> : null}
        <span>{value}</span>
      </dd>
    </div>
  )
}

function isAbort(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError'
}

export default ProfilePage
