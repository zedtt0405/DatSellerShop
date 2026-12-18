import { AdminApiError, adminCatalogError, adminRequest } from './admin.ts'
import type { PageResponse } from './catalog.ts'

export const ROLES = ['CUSTOMER', 'STAFF', 'ADMIN'] as const
export const ROLE_LABEL: Record<string, string> = { CUSTOMER: 'Khách hàng', STAFF: 'Nhân viên', ADMIN: 'Quản trị' }

export const USER_STATUSES = ['ACTIVE', 'INACTIVE', 'BLOCKED'] as const
export const USER_STATUS_LABEL: Record<string, string> = {
  ACTIVE: 'Hoạt động',
  INACTIVE: 'Ngừng hoạt động',
  BLOCKED: 'Đã khóa',
}

export function userStatusTone(status: string): string {
  if (status === 'ACTIVE') return 'bg-neon'
  if (status === 'BLOCKED') return 'bg-ink text-white'
  return 'bg-sun'
}

export type Account = {
  id: number
  username: string
  email: string
  fullName: string
  phoneNumber: string | null
  status: string
  roles: string[]
  createdAt: string
  updatedAt: string
}

export type StaffCreateInput = {
  username: string
  email: string
  password: string
  fullName: string
  phoneNumber: string | null
}

export type StaffUpdateInput = { email: string; fullName: string; phoneNumber: string | null }

const TEXT: Record<string, string> = {
  'You cannot change your own role': 'Không thể tự đổi quyền của chính mình.',
  'You cannot change your own account status': 'Không thể tự khóa hoặc mở khóa tài khoản của chính mình.',
  'At least one active ADMIN account must remain': 'Phải còn ít nhất một tài khoản ADMIN đang hoạt động.',
  'Only STAFF accounts can be edited here': 'Chỉ sửa được thông tin tài khoản nhân viên.',
  'Username already exists': 'Tên đăng nhập đã tồn tại.',
  'Email already exists': 'Email đã tồn tại.',
  'Account not found': 'Không tìm thấy tài khoản.',
  'Use your own profile to change your password': 'Hãy đổi mật khẩu của chính bạn trong trang Đổi mật khẩu.',
  'ADMIN passwords cannot be reset with this support tool': 'Không thể đặt lại mật khẩu tài khoản ADMIN bằng chức năng hỗ trợ này.',
  'Only CUSTOMER or STAFF accounts can be reset here': 'Chỉ đặt lại được mật khẩu tài khoản khách hàng hoặc nhân viên.',
  'New password and confirmation do not match': 'Mật khẩu xác nhận không khớp.',
  'Account is not active': 'Tài khoản đang bị khóa hoặc ngừng hoạt động.',
  'Too many password reset requests. Try again later.': 'Đã gửi quá nhiều lần. Thử lại sau 15 phút.',
}

export function accountError(error: unknown, fallback: string): string {
  if (error instanceof AdminApiError) {
    if (error.status === 403) return 'Chỉ tài khoản ADMIN được quản lý nhân viên và phân quyền.'
    if (error.serverMessage && TEXT[error.serverMessage]) return TEXT[error.serverMessage]
  }
  return adminCatalogError(error, fallback)
}

export function listAccounts(
  token: string,
  filters: { role: string; status: string; q: string; page: number; size: number },
  signal?: AbortSignal,
): Promise<PageResponse<Account>> {
  const params = new URLSearchParams({ page: String(filters.page), size: String(filters.size) })
  if (filters.role) params.set('role', filters.role)
  if (filters.status) params.set('status', filters.status)
  if (filters.q.trim()) params.set('q', filters.q.trim())
  return adminRequest(`/api/admin/accounts?${params.toString()}`, { method: 'GET', token, signal, ok: [200] })
}

export function createStaff(token: string, input: StaffCreateInput): Promise<Account> {
  return adminRequest('/api/admin/accounts/staff', { method: 'POST', token, body: input, ok: [201] })
}

export function updateStaff(token: string, id: number, input: StaffUpdateInput): Promise<Account> {
  return adminRequest(`/api/admin/accounts/${id}`, { method: 'PATCH', token, body: input, ok: [200] })
}

export function setAccountStatus(token: string, id: number, status: string): Promise<Account> {
  return adminRequest(`/api/admin/accounts/${id}/status`, { method: 'PATCH', token, body: { status }, ok: [200] })
}

export function setAccountRole(token: string, id: number, role: string): Promise<Account> {
  return adminRequest(`/api/admin/accounts/${id}/role`, { method: 'PUT', token, body: { role }, ok: [200] })
}

export type AccountAudit = { id: number; createdAt: string; actorUsername: string; targetUsername: string; action: string }

export const AUDIT_LABEL: Record<string, string> = {
  ADMIN_SET_TEMP_PASSWORD: 'Đặt mật khẩu tạm',
  ADMIN_SENT_RESET_LINK: 'Gửi link đặt lại qua email',
  ADMIN_RESET_LINK_NOT_SENT: 'Gửi link thất bại (SMTP không nhận)',
}

export function getAccount(token: string, id: number, signal?: AbortSignal): Promise<Account & { mustChangePassword: boolean }> {
  return adminRequest(`/api/admin/accounts/${id}`, { method: 'GET', token, signal, ok: [200] })
}

export function getAccountAudit(token: string, id: number, signal?: AbortSignal): Promise<AccountAudit[]> {
  return adminRequest(`/api/admin/accounts/${id}/audit`, { method: 'GET', token, signal, ok: [200] })
}

export function setTemporaryPassword(token: string, id: number, newPassword: string, confirmPassword: string): Promise<Account> {
  return adminRequest(`/api/admin/accounts/${id}/password`, {
    method: 'POST',
    token,
    body: { newPassword, confirmPassword },
    ok: [200],
  })
}

export function sendResetLink(token: string, id: number): Promise<{ sent: boolean }> {
  return adminRequest(`/api/admin/accounts/${id}/password-reset-link`, { method: 'POST', token, body: {}, ok: [200] })
}
