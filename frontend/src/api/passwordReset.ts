import { apiUrl } from './catalog.ts'

export class PasswordResetError extends Error {
  readonly status: number
  constructor(message: string, status: number) {
    super(message)
    this.name = 'PasswordResetError'
    this.status = status
  }
}

/** Staff/customer link reset: POST /api/auth/password/reset → 204. Separate from OTP /api/auth/reset-password. */
export async function resetPasswordWithToken(token: string, newPassword: string): Promise<void> {
  let response: Response
  try {
    response = await fetch(apiUrl('/api/auth/password/reset'), {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, newPassword }),
    })
  } catch {
    throw new PasswordResetError('Không kết nối được máy chủ.', 0)
  }
  if (response.status === 204) return
  let serverMessage = ''
  try {
    const payload = (await response.json()) as { message?: unknown }
    if (typeof payload.message === 'string') serverMessage = payload.message
  } catch {
    /* keep empty */
  }
  throw new PasswordResetError(serverMessage, response.status)
}

export function passwordResetErrorMessage(error: unknown): string {
  if (!(error instanceof PasswordResetError)) return 'Có lỗi xảy ra. Thử lại sau.'
  if (error.status === 0) return 'Không kết nối được máy chủ.'
  if (error.status === 429) return 'Bạn đã yêu cầu quá nhiều lần. Vui lòng thử lại sau 15 phút.'
  if (error.message === 'Reset link is invalid or has expired') {
    return 'Liên kết đặt lại mật khẩu không hợp lệ, đã hết hạn hoặc đã được sử dụng. Hãy yêu cầu liên kết mới.'
  }
  if (error.status === 400) return 'Dữ liệu không hợp lệ. Kiểm tra lại mật khẩu.'
  return 'Máy chủ gặp sự cố. Thử lại sau.'
}

export function validateNewPassword(password: string, confirm: string): string | null {
  if (password.length < 8 || password.length > 72) return 'Mật khẩu mới cần từ 8 đến 72 ký tự.'
  if (password !== confirm) return 'Mật khẩu xác nhận không khớp.'
  return null
}
