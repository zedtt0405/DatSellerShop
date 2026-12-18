import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router'
import { AdminApiError } from '../../api/admin.ts'
import {
  AUDIT_LABEL,
  ROLE_LABEL,
  accountError,
  getAccount,
  getAccountAudit,
  sendResetLink,
  setTemporaryPassword,
  type Account,
  type AccountAudit,
} from '../../api/adminAccounts.ts'
import { USER_STATUS_LABEL, userStatusTone } from '../../api/adminAccounts.ts'
import { formatChatTime } from '../../api/support.ts'
import { useAuth } from '../../auth/auth-context.ts'
import AdminNav from '../../components/admin/AdminNav.tsx'
import AdminOnly from '../../components/admin/AdminOnly.tsx'
import StaffGate from '../../components/admin/StaffGate.tsx'

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'
const field = `mt-1 min-h-11 w-full border border-line bg-white px-3 text-sm text-ink ${focusRing}`
const btn = `inline-flex min-h-11 items-center justify-center px-4 text-sm font-semibold disabled:opacity-60 ${focusRing}`

type Detail = Account & { mustChangePassword: boolean }

function AdminAccountDetailPage() {
  return (
    <StaffGate title="Chi tiết tài khoản">
      {(userId) => (
        <AdminOnly title="Chi tiết tài khoản">
          <AccountDetail key={userId} myId={userId} />
        </AdminOnly>
      )}
    </StaffGate>
  )
}

function AccountDetail({ myId }: { myId: number }) {
  const id = Number(useParams().id)
  const { getAccessToken, expireSession } = useAuth()
  const [account, setAccount] = useState<Detail | null>(null)
  const [audit, setAudit] = useState<AccountAudit[]>([])
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
  const [tick, setTick] = useState(0)

  const fail = useCallback(
    (caught: unknown, fallback: string) => {
      const token = getAccessToken()
      if (caught instanceof AdminApiError && caught.status === 401 && token) expireSession(token)
      return accountError(caught, fallback)
    },
    [expireSession, getAccessToken],
  )

  useEffect(() => {
    const token = getAccessToken()
    if (!token || !Number.isFinite(id)) return
    const controller = new AbortController()
    void Promise.all([getAccount(token, id, controller.signal), getAccountAudit(token, id, controller.signal)])
      .then(([a, log]) => {
        setAccount(a)
        setAudit(log)
        setError(null)
      })
      .catch((caught: unknown) => {
        if (!(caught instanceof Error && caught.name === 'AbortError')) setError(fail(caught, 'Không tải được tài khoản.'))
      })
    return () => controller.abort()
  }, [fail, getAccessToken, id, tick])

  const supportable = account != null && account.id !== myId && !account.roles.includes('ADMIN')

  return (
    <section className="mx-auto max-w-4xl px-4 py-12 md:px-6 md:py-16">
      <AdminNav />
      <Link to="/admin/accounts?role=" className={`mt-6 inline-flex min-h-11 items-center text-sm font-semibold text-ink underline ${focusRing}`}>
        Tất cả tài khoản
      </Link>
      {error ? (
        <p className="mt-4 border-l-4 border-sun pl-2 text-sm text-ink" role="alert">
          {error}
        </p>
      ) : null}
      {!account && !error ? <p className="mt-4 text-sm text-ash">Đang tải...</p> : null}
      {account ? (
        <>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-ink md:text-4xl">{account.fullName}</h1>
          <dl className="mt-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
            <Row label="Tên đăng nhập" value={`@${account.username}`} />
            <Row label="Email" value={account.email} />
            <Row label="Số điện thoại" value={account.phoneNumber ?? '—'} />
            <Row label="Quyền" value={account.roles.map((r) => ROLE_LABEL[r] ?? r).join(', ')} />
            <div>
              <dt className="text-xs text-ash">Trạng thái</dt>
              <dd className="mt-1">
                <span className={`px-2 py-0.5 text-xs font-semibold ${userStatusTone(account.status)}`}>
                  {USER_STATUS_LABEL[account.status] ?? account.status}
                </span>
                {account.mustChangePassword ? (
                  <span className="ml-2 bg-sun px-2 py-0.5 text-xs font-semibold text-ink">Phải đổi mật khẩu tạm</span>
                ) : null}
              </dd>
            </div>
            <Row label="Ngày tạo" value={formatChatTime(account.createdAt)} />
          </dl>
          {account.roles.includes('CUSTOMER') ? (
            <Link to={`/admin/customers/${account.id}`} className={`mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-ink underline ${focusRing}`}>
              Xem lịch sử đơn hàng
            </Link>
          ) : null}

          {notice ? (
            <p className={`mt-6 border-l-4 pl-2 text-sm text-ink ${notice.kind === 'error' ? 'border-sun' : 'border-neon'}`} role={notice.kind === 'error' ? 'alert' : 'status'}>
              {notice.text}
            </p>
          ) : null}

          {supportable ? (
            <PasswordSupport
              account={account}
              onDone={(text, kind = 'ok') => {
                setNotice({ kind, text })
                setTick((t) => t + 1)
              }}
              fail={fail}
            />
          ) : (
            <p className="mt-8 border border-line p-4 text-sm text-ash">
              {account.id === myId
                ? 'Đây là tài khoản của bạn. Đổi mật khẩu trong trang Đổi mật khẩu.'
                : 'Không thể đặt lại mật khẩu tài khoản ADMIN bằng chức năng hỗ trợ này.'}
            </p>
          )}

          <section className="mt-10">
            <h2 className="text-xl font-semibold text-ink">Nhật ký hỗ trợ</h2>
            {audit.length === 0 ? <p className="mt-2 text-sm text-ash">Chưa có thao tác nào.</p> : null}
            <ul className="mt-2 border-t border-line">
              {audit.map((a) => (
                <li key={a.id} className="border-b border-line py-2 text-sm text-ink">
                  {formatChatTime(a.createdAt)} · <strong>@{a.actorUsername}</strong> · {AUDIT_LABEL[a.action] ?? a.action}
                </li>
              ))}
            </ul>
          </section>
        </>
      ) : null}
    </section>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-ash">{label}</dt>
      <dd className="mt-1 break-all text-ink">{value}</dd>
    </div>
  )
}

function PasswordSupport({
  account,
  onDone,
  fail,
}: {
  account: Detail
  onDone: (text: string, kind?: 'ok' | 'error') => void
  fail: (caught: unknown, fallback: string) => string
}) {
  const { getAccessToken } = useAuth()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [acknowledged, setAcknowledged] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (password.length < 8 || password.length > 72) return setError('Mật khẩu tạm cần từ 8 đến 72 ký tự.')
    if (password !== confirm) return setError('Mật khẩu xác nhận không khớp.')
    if (!acknowledged) return setError('Hãy tích xác nhận thao tác trước khi đặt lại.')
    const token = getAccessToken()
    if (!token) return
    setBusy(true)
    setError(null)
    try {
      await setTemporaryPassword(token, account.id, password, confirm)
      setPassword('')
      setConfirm('')
      setAcknowledged(false)
      onDone(`Đã đặt mật khẩu tạm cho @${account.username}. Mọi phiên cũ đã bị đăng xuất; người dùng phải đổi mật khẩu khi đăng nhập. Gửi mật khẩu tạm qua kênh an toàn, không gửi qua email.`)
    } catch (caught) {
      setError(fail(caught, 'Không đặt lại được mật khẩu.'))
    } finally {
      setBusy(false)
    }
  }

  async function emailLink() {
    const token = getAccessToken()
    if (!token) return
    setBusy(true)
    try {
      const result = await sendResetLink(token, account.id)
      onDone(
        result.sent
          ? `Đã gửi email chứa link tự đặt lại mật khẩu tới ${account.email}.`
          : 'Máy chủ email không nhận thư (SMTP chưa cấu hình hoặc lỗi). Chưa có email nào được gửi.',
        result.sent ? 'ok' : 'error',
      )
    } catch (caught) {
      onDone(fail(caught, 'Không gửi được link.'), 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="mt-8 border border-ink p-4 md:p-6">
      <h2 className="text-xl font-semibold text-ink">Đặt lại mật khẩu</h2>
      <p className="mt-1 text-sm leading-6 text-ash">
        Bạn không xem được mật khẩu hiện tại. Có thể đặt một mật khẩu tạm (người dùng phải đổi ở lần đăng nhập tới) hoặc gửi
        link để họ tự đặt mật khẩu qua email.
      </p>
      <form className="mt-4 grid gap-3 md:grid-cols-2" onSubmit={(e) => void submit(e)} noValidate>
        <label className="block text-sm text-ink">
          Mật khẩu tạm mới
          <input className={field} type="password" autoComplete="new-password" maxLength={72} value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        <label className="block text-sm text-ink">
          Xác nhận mật khẩu tạm
          <input className={field} type="password" autoComplete="new-password" maxLength={72} value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </label>
        <label className="flex min-h-11 items-center gap-2 text-sm text-ink md:col-span-2">
          <input type="checkbox" checked={acknowledged} onChange={(e) => setAcknowledged(e.target.checked)} />
          Tôi xác nhận đặt lại mật khẩu cho @{account.username}; mọi phiên đăng nhập hiện tại của tài khoản này sẽ bị đăng xuất.
        </label>
        {error ? (
          <p className="border-l-4 border-sun pl-2 text-sm text-ink md:col-span-2" role="alert">
            {error}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2 md:col-span-2">
          <button type="submit" className={`${btn} bg-ink text-white`} disabled={busy}>
            {busy ? 'Đang xử lý...' : 'Đặt mật khẩu tạm'}
          </button>
          <button type="button" className={`${btn} border border-ink text-ink`} disabled={busy || account.status !== 'ACTIVE'} onClick={() => void emailLink()}>
            Gửi link tự đặt lại qua email
          </button>
        </div>
      </form>
    </section>
  )
}

export default AdminAccountDetailPage
