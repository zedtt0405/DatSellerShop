import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { AdminApiError } from '../../api/admin.ts'
import {
  ROLES,
  ROLE_LABEL,
  USER_STATUSES,
  USER_STATUS_LABEL,
  accountError,
  createStaff,
  listAccounts,
  setAccountRole,
  setAccountStatus,
  updateStaff,
  userStatusTone,
  type Account,
} from '../../api/adminAccounts.ts'
import type { PageResponse } from '../../api/catalog.ts'
import { useAuth } from '../../auth/auth-context.ts'
import AdminNav from '../../components/admin/AdminNav.tsx'
import AdminOnly from '../../components/admin/AdminOnly.tsx'
import StaffGate from '../../components/admin/StaffGate.tsx'

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'
const field = `mt-1 min-h-11 w-full border border-line bg-white px-3 text-sm text-ink ${focusRing}`
const btn = `inline-flex min-h-11 items-center justify-center px-4 text-sm font-semibold disabled:opacity-60 ${focusRing}`
const PAGE_SIZE = 20
const PHONE = /^[0-9+\-\s]{8,20}$/
const USERNAME = /^[a-zA-Z0-9._-]+$/

type Notice = { kind: 'ok' | 'error'; text: string } | null

function AdminAccountsPage() {
  return (
    <StaffGate title="Nhân viên & phân quyền">
      {(userId) => (
        <AdminOnly title="Nhân viên & phân quyền">
          <AccountsManager key={userId} currentUserId={userId} />
        </AdminOnly>
      )}
    </StaffGate>
  )
}

function AccountsManager({ currentUserId }: { currentUserId: number }) {
  const { getAccessToken, expireSession } = useAuth()
  const [params, setParams] = useSearchParams()
  const role = params.has('role') ? (ROLES.includes(params.get('role') as never) ? (params.get('role') as string) : '') : 'STAFF'
  const status = USER_STATUSES.includes(params.get('status') as never) ? (params.get('status') as string) : ''
  const q = params.get('q') ?? ''
  const page = Math.max(0, Number.parseInt(params.get('page') ?? '0', 10) || 0)
  const key = `${role}|${status}|${q}|${page}`
  const [draft, setDraft] = useState(q)
  const [data, setData] = useState<PageResponse<Account> | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<Notice>(null)
  const [creating, setCreating] = useState(false)
  const [reloadTick, setReloadTick] = useState(0)
  const [settled, setSettled] = useState<string | null>(null)
  const loading = settled !== `${key}|${reloadTick}`

  useEffect(() => {
    const token = getAccessToken()
    if (!token) return
    const controller = new AbortController()
    const done = `${key}|${reloadTick}`
    const [r, s, query, p] = key.split('|')
    void listAccounts(token, { role: r, status: s, q: query, page: Number(p), size: PAGE_SIZE }, controller.signal)
      .then((next) => {
        setData(next)
        setError(null)
      })
      .catch((caught: unknown) => {
        if (caught instanceof Error && caught.name === 'AbortError') return
        if (caught instanceof AdminApiError && caught.status === 401 && getAccessToken() === token) {
          expireSession(token)
          return
        }
        setError(accountError(caught, 'Không tải được danh sách tài khoản.'))
      })
      .finally(() => {
        if (!controller.signal.aborted) setSettled(done)
      })
    return () => controller.abort()
  }, [expireSession, getAccessToken, key, reloadTick])

  function apply(next: { role?: string; status?: string; q?: string; page?: number }) {
    const merged = { role, status, q, page: 0, ...next }
    const search = new URLSearchParams()
    search.set('role', merged.role)
    if (merged.status) search.set('status', merged.status)
    if (merged.q.trim()) search.set('q', merged.q.trim())
    if (merged.page > 0) search.set('page', String(merged.page))
    setParams(search)
  }

  const reload = (text?: string) => {
    if (text) setNotice({ kind: 'ok', text })
    setReloadTick((t) => t + 1)
  }

  return (
    <section className="mx-auto max-w-6xl px-4 py-12 md:px-6 md:py-16">
      <AdminNav />
      <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-ink md:text-4xl">Nhân viên &amp; phân quyền</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-ash">
            Tạo tài khoản nhân viên, khóa/mở khóa và đổi quyền. Quyền và trạng thái được kiểm tra ở máy chủ trên mọi request, nên
            thay đổi có hiệu lực ngay cả với phiên đăng nhập cũ. Không thể tự đổi quyền của mình hay khóa ADMIN cuối cùng.
          </p>
        </div>
        {!creating ? (
          <button
            type="button"
            className={`${btn} bg-neon text-ink`}
            onClick={() => {
              setNotice(null)
              setCreating(true)
            }}
          >
            Tạo nhân viên
          </button>
        ) : null}
      </div>

      {creating ? (
        <StaffForm
          account={null}
          onDone={(text) => {
            setCreating(false)
            reload(text)
          }}
          onCancel={() => setCreating(false)}
        />
      ) : null}

      <form
        className="mt-6 grid gap-3 md:grid-cols-[minmax(0,1fr)_11rem_11rem_auto]"
        onSubmit={(event) => {
          event.preventDefault()
          apply({ q: draft })
        }}
      >
        <label className="block text-sm text-ink">
          Tìm theo tên đăng nhập, email, họ tên, SĐT
          <input className={field} value={draft} maxLength={100} onChange={(e) => setDraft(e.target.value)} />
        </label>
        <label className="block text-sm text-ink">
          Quyền
          <select className={field} value={role} onChange={(e) => apply({ role: e.target.value, q: draft })}>
            <option value="">Tất cả</option>
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABEL[r]}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm text-ink">
          Trạng thái
          <select className={field} value={status} onChange={(e) => apply({ status: e.target.value, q: draft })}>
            <option value="">Tất cả</option>
            {USER_STATUSES.map((s) => (
              <option key={s} value={s}>
                {USER_STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        </label>
        <div className="flex items-end">
          <button type="submit" className={`${btn} bg-ink text-white`}>
            Tìm
          </button>
        </div>
      </form>

      {notice ? (
        <p
          className={`mt-4 text-sm text-ink ${notice.kind === 'error' ? 'border-l-4 border-sun pl-2' : 'border-l-4 border-neon pl-2'}`}
          role={notice.kind === 'error' ? 'alert' : 'status'}
        >
          {notice.text}
        </p>
      ) : null}
      {error ? (
        <div className="mt-6 flex flex-wrap items-center gap-3" role="alert">
          <p className="text-sm text-ink">{error}</p>
          <button type="button" className={`${btn} bg-neon text-ink`} onClick={() => reload()}>
            Thử lại
          </button>
        </div>
      ) : null}
      {loading && !data ? <p className="mt-6 text-sm text-ash">Đang tải...</p> : null}

      {data ? (
        <div className={loading ? 'opacity-60' : ''} aria-busy={loading}>
          <p className="mt-6 text-sm text-ash">{data.totalElements} tài khoản</p>
          {data.content.length === 0 ? <p className="mt-3 text-sm text-ink">Không có tài khoản phù hợp.</p> : null}
          <ul className="mt-3 border-t border-line">
            {data.content.map((account) => (
              <AccountRow
                key={`${account.id}:${account.updatedAt}:${account.roles.join()}:${account.status}`}
                account={account}
                isSelf={account.id === currentUserId}
                onChanged={(text) => reload(text)}
                onError={(text) => setNotice({ kind: 'error', text })}
              />
            ))}
          </ul>
          {data.totalPages > 1 ? (
            <div className="mt-4 flex items-center gap-3">
              <button type="button" className={`${btn} border border-ink text-ink`} disabled={data.first} onClick={() => apply({ page: page - 1 })}>
                Trang trước
              </button>
              <span className="text-sm text-ash">
                {data.page + 1}/{data.totalPages}
              </span>
              <button type="button" className={`${btn} border border-ink text-ink`} disabled={data.last} onClick={() => apply({ page: page + 1 })}>
                Trang sau
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}

function AccountRow({
  account,
  isSelf,
  onChanged,
  onError,
}: {
  account: Account
  isSelf: boolean
  onChanged: (text: string) => void
  onError: (text: string) => void
}) {
  const { getAccessToken, expireSession } = useAuth()
  const currentRole = account.roles.includes('ADMIN') ? 'ADMIN' : account.roles.includes('STAFF') ? 'STAFF' : 'CUSTOMER'
  const [role, setRole] = useState(currentRole)
  const [confirm, setConfirm] = useState<'role' | 'status' | null>(null)
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  const blocked = account.status !== 'ACTIVE'
  const isStaffOnly = account.roles.includes('STAFF') && !account.roles.includes('ADMIN')

  async function run(action: (token: string) => Promise<unknown>, okText: string, failText: string) {
    const token = getAccessToken()
    if (!token || lock.current) return
    lock.current = true
    setBusy(true)
    try {
      await action(token)
      onChanged(okText)
    } catch (caught) {
      if (caught instanceof AdminApiError && caught.status === 401 && getAccessToken() === token) expireSession(token)
      onError(accountError(caught, failText))
      setRole(currentRole)
    } finally {
      lock.current = false
      setBusy(false)
      setConfirm(null)
    }
  }

  return (
    <li className="border-b border-line py-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-ink">
            {account.fullName} <span className="font-normal text-ash">@{account.username}</span>
            {isSelf ? <span className="ml-2 bg-sun px-1.5 text-xs text-ink">Bạn</span> : null}
          </p>
          <p className="mt-1 break-all text-xs text-ash">
            {account.email}
            {account.phoneNumber ? ` · ${account.phoneNumber}` : ''}
          </p>
          <p className="mt-2 flex flex-wrap gap-2 text-xs">
            {account.roles.map((r) => (
              <span key={r} className="border border-ink px-2 py-0.5 font-semibold text-ink">
                {ROLE_LABEL[r] ?? r}
              </span>
            ))}
            <span className={`px-2 py-0.5 font-semibold ${userStatusTone(account.status)}`}>
              {USER_STATUS_LABEL[account.status] ?? account.status}
            </span>
          </p>
          <Link to={`/admin/accounts/${account.id}`} className={`mr-4 mt-1 inline-flex min-h-11 items-center text-xs font-semibold text-ink underline ${focusRing}`}>
            Chi tiết &amp; mật khẩu
          </Link>
          {account.roles.includes('CUSTOMER') ? (
            <Link to={`/admin/customers/${account.id}`} className={`mt-1 inline-flex min-h-11 items-center text-xs font-semibold text-ink underline ${focusRing}`}>
              Xem chi tiết &amp; lịch sử đơn hàng
            </Link>
          ) : null}
        </div>
        {isSelf ? (
          <p className="max-w-xs text-xs text-ash">Không thể tự đổi quyền hoặc khóa tài khoản đang đăng nhập.</p>
        ) : (
          <div className="flex flex-wrap items-end gap-2">
            <label className="block text-xs text-ink">
              Quyền
              <select
                className={`${field} w-36`}
                value={role}
                disabled={busy}
                onChange={(e) => {
                  setRole(e.target.value)
                  setConfirm(e.target.value === currentRole ? null : 'role')
                }}
              >
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABEL[r]}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className={`${btn} ${blocked ? 'bg-neon text-ink' : 'border border-ink text-ink'}`}
              disabled={busy}
              onClick={() => setConfirm('status')}
            >
              {blocked ? 'Mở khóa' : 'Khóa'}
            </button>
            {isStaffOnly ? (
              <button type="button" className={`${btn} border border-ink text-ink`} disabled={busy} onClick={() => setEditing((v) => !v)}>
                {editing ? 'Đóng' : 'Sửa thông tin'}
              </button>
            ) : null}
          </div>
        )}
      </div>

      {confirm ? (
        <div className="mt-3 flex flex-wrap items-center gap-2 border-l-4 border-sun pl-3 text-sm text-ink">
          <span>
            {confirm === 'role'
              ? `Đổi quyền của @${account.username} từ ${ROLE_LABEL[currentRole]} sang ${ROLE_LABEL[role]}?${
                  role === 'ADMIN' ? ' Tài khoản sẽ có toàn quyền quản trị.' : ''
                }`
              : blocked
                ? `Mở khóa @${account.username}? Tài khoản đăng nhập lại được bằng mật khẩu cũ.`
                : `Khóa @${account.username}? Mọi phiên đăng nhập của tài khoản này bị chặn ngay.`}
          </span>
          <button
            type="button"
            className={`${btn} bg-ink text-white`}
            disabled={busy}
            onClick={() =>
              confirm === 'role'
                ? void run((t) => setAccountRole(t, account.id, role), `Đã đổi quyền @${account.username} thành ${ROLE_LABEL[role]}.`, 'Không đổi được quyền.')
                : void run(
                    (t) => setAccountStatus(t, account.id, blocked ? 'ACTIVE' : 'BLOCKED'),
                    blocked ? `Đã mở khóa @${account.username}.` : `Đã khóa @${account.username}.`,
                    'Không đổi được trạng thái.',
                  )
            }
          >
            {busy ? 'Đang lưu...' : 'Xác nhận'}
          </button>
          <button
            type="button"
            className={`${btn} border border-ink text-ink`}
            disabled={busy}
            onClick={() => {
              setConfirm(null)
              setRole(currentRole)
            }}
          >
            Thôi
          </button>
        </div>
      ) : null}

      {editing ? (
        <StaffForm
          account={account}
          onDone={(text) => {
            setEditing(false)
            onChanged(text)
          }}
          onCancel={() => setEditing(false)}
        />
      ) : null}
    </li>
  )
}

function StaffForm({
  account,
  onDone,
  onCancel,
}: {
  account: Account | null
  onDone: (text: string) => void
  onCancel: () => void
}) {
  const { getAccessToken, expireSession } = useAuth()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [email, setEmail] = useState(account?.email ?? '')
  const [fullName, setFullName] = useState(account?.fullName ?? '')
  const [phone, setPhone] = useState(account?.phoneNumber ?? '')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  function validate(): string | null {
    if (!account) {
      const u = username.trim()
      if (u.length < 3 || u.length > 50 || !USERNAME.test(u)) return 'Tên đăng nhập 3–50 ký tự: chữ, số, dấu chấm, gạch dưới, gạch ngang.'
      if (password.length < 8 || password.length > 72) return 'Mật khẩu ban đầu cần 8–72 ký tự.'
    }
    if (!email.trim() || email.trim().length > 100 || !email.includes('@')) return 'Email không hợp lệ.'
    if (!fullName.trim() || fullName.trim().length > 100) return 'Họ tên bắt buộc, tối đa 100 ký tự.'
    if (phone.trim() && !PHONE.test(phone.trim())) return 'Số điện thoại 8–20 ký tự, chỉ gồm số, +, - hoặc khoảng trắng.'
    return null
  }

  async function submit() {
    const problem = validate()
    if (problem) return setError(problem)
    const token = getAccessToken()
    if (!token || busy) return
    setBusy(true)
    setError(null)
    const base = { email: email.trim(), fullName: fullName.trim(), phoneNumber: phone.trim() || null }
    try {
      if (account) {
        await updateStaff(token, account.id, base)
        onDone(`Đã cập nhật thông tin @${account.username}.`)
      } else {
        const created = await createStaff(token, { ...base, username: username.trim(), password })
        onDone(`Đã tạo nhân viên @${created.username}. Gửi mật khẩu ban đầu cho nhân viên qua kênh an toàn.`)
      }
    } catch (caught) {
      if (caught instanceof AdminApiError && caught.status === 401 && getAccessToken() === token) expireSession(token)
      setError(accountError(caught, 'Không lưu được tài khoản.'))
      setBusy(false)
    }
  }

  return (
    <form
      className="mt-4 grid gap-3 border border-ink p-4 md:grid-cols-2"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        void submit()
      }}
    >
      <h2 className="text-lg font-semibold text-ink md:col-span-2">{account ? `Sửa @${account.username}` : 'Tạo tài khoản nhân viên (STAFF)'}</h2>
      {!account ? (
        <>
          <label className="block text-sm text-ink">
            Tên đăng nhập *
            <input className={field} value={username} maxLength={50} autoComplete="off" onChange={(e) => setUsername(e.target.value)} />
          </label>
          <label className="block text-sm text-ink">
            Mật khẩu ban đầu *
            <input
              className={field}
              type="password"
              value={password}
              maxLength={72}
              autoComplete="new-password"
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
        </>
      ) : null}
      <label className="block text-sm text-ink">
        Email *
        <input className={field} type="email" value={email} maxLength={100} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <label className="block text-sm text-ink">
        Họ tên *
        <input className={field} value={fullName} maxLength={100} onChange={(e) => setFullName(e.target.value)} />
      </label>
      <label className="block text-sm text-ink">
        Số điện thoại
        <input className={field} value={phone} maxLength={20} onChange={(e) => setPhone(e.target.value)} />
      </label>
      {error ? (
        <p className="border-l-4 border-sun pl-2 text-sm text-ink md:col-span-2" role="alert">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2 md:col-span-2">
        <button type="submit" className={`${btn} bg-neon text-ink`} disabled={busy}>
          {busy ? 'Đang lưu...' : account ? 'Lưu' : 'Tạo nhân viên'}
        </button>
        <button type="button" className={`${btn} border border-ink text-ink`} disabled={busy} onClick={onCancel}>
          Hủy
        </button>
      </div>
    </form>
  )
}

export default AdminAccountsPage
