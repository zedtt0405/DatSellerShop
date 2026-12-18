import { apiUrl, type PageResponse } from './catalog.ts'

export type SupportPerson = { id: number; username: string; fullName: string }

export type ConversationSummary = {
  id: number
  status: 'WAITING' | 'ASSIGNED' | 'CLOSED' | string
  customer: SupportPerson
  assignedStaff: SupportPerson | null
  createdAt: string
  lastMessageAt: string
  closedAt: string | null
  lastMessagePreview: string | null
  unreadCount: number
}

export type SupportMessage = {
  id: number
  senderRole: string
  senderName: string
  mine: boolean
  content: string
  createdAt: string
}

export type ConversationDetail = {
  conversation: ConversationSummary
  messages: SupportMessage[]
  otherLastReadAt: string | null
  canReply: boolean
}

export type StaffSummary = { waitingCount: number; myOpenCount: number; myUnreadCount: number }

export type SupportEvent = {
  type: string
  conversationId: number
  status: string
  assignedStaffId: number | null
}

export const MAX_MESSAGE_LENGTH = 2000

export const STATUS_LABEL: Record<string, string> = {
  WAITING: 'Đang chờ',
  ASSIGNED: 'Đang hỗ trợ',
  CLOSED: 'Đã kết thúc',
}

export class SupportApiError extends Error {
  readonly status: number
  readonly serverMessage: string | null
  constructor(status: number, serverMessage: string | null) {
    super(serverMessage ?? `HTTP ${status}`)
    this.name = 'SupportApiError'
    this.status = status
    this.serverMessage = serverMessage
  }
}

const SERVER_TEXT: Record<string, string> = {
  'Conversation was already taken by another staff member': 'Cuộc trò chuyện đã được nhân viên khác nhận.',
  'Conversation is closed': 'Cuộc trò chuyện đã kết thúc.',
  'You cannot reply to this conversation': 'Bạn không có quyền trả lời cuộc trò chuyện này.',
  'Message must not be empty': 'Tin nhắn không được để trống.',
  'Message is too long': `Tin nhắn tối đa ${MAX_MESSAGE_LENGTH} ký tự.`,
  'Too many messages. Slow down.': 'Bạn gửi quá nhanh. Vui lòng đợi một chút.',
  'Conversation not found': 'Không tìm thấy cuộc trò chuyện.',
  'Target must be an active STAFF or ADMIN account': 'Người nhận phải là nhân viên hoặc quản trị đang hoạt động.',
  'Password change required': 'Bạn cần đổi mật khẩu tạm trước.',
}

export function supportError(error: unknown, fallback: string): string {
  if (!(error instanceof SupportApiError)) return fallback
  if (error.status === 0) return 'Không kết nối được máy chủ.'
  if (error.serverMessage && SERVER_TEXT[error.serverMessage]) return SERVER_TEXT[error.serverMessage]
  if (error.status === 401) return 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.'
  if (error.status === 403) return 'Tài khoản không có quyền dùng chức năng này.'
  return fallback
}

async function call<T>(method: string, path: string, token: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  let response: Response
  try {
    response = await fetch(apiUrl(path), {
      method,
      signal,
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') throw error
    throw new SupportApiError(0, null)
  }
  if (response.status === 204) return null as T
  if (!response.ok) {
    let message: string | null = null
    try {
      const payload = (await response.json()) as { message?: unknown }
      if (typeof payload.message === 'string') message = payload.message
    } catch {
      /* no body */
    }
    throw new SupportApiError(response.status, message)
  }
  return (await response.json()) as T
}

// ---------- customer ----------
export const getMyConversation = (t: string, s?: AbortSignal) =>
  call<ConversationDetail | null>('GET', '/api/support/conversation', t, undefined, s)
export const openConversation = (t: string) => call<ConversationDetail>('POST', '/api/support/conversation', t, {})

// ---------- shared ----------
const base = (staff: boolean) => (staff ? '/api/staff/support' : '/api/support')
export const getConversation = (t: string, id: number, staff: boolean, s?: AbortSignal) =>
  call<ConversationDetail>('GET', `${base(staff)}/conversations/${id}`, t, undefined, s)
export const sendMessage = (t: string, id: number, content: string, staff: boolean) =>
  call<SupportMessage>('POST', `${base(staff)}/conversations/${id}/messages`, t, { content })
export const markRead = (t: string, id: number, staff: boolean) =>
  call<null>('POST', `${base(staff)}/conversations/${id}/read`, t, {})

// ---------- staff / admin ----------
export const getQueue = (t: string, s?: AbortSignal) => call<ConversationSummary[]>('GET', '/api/staff/support/queue', t, undefined, s)
export const getMine = (t: string, s?: AbortSignal) => call<ConversationSummary[]>('GET', '/api/staff/support/mine', t, undefined, s)
export const getStaffSummary = (t: string, s?: AbortSignal) =>
  call<StaffSummary>('GET', '/api/staff/support/summary', t, undefined, s)
export const claimConversation = (t: string, id: number) =>
  call<ConversationDetail>('POST', `/api/staff/support/conversations/${id}/claim`, t, {})
export const releaseConversation = (t: string, id: number) =>
  call<ConversationDetail>('POST', `/api/staff/support/conversations/${id}/release`, t, {})
export const closeConversation = (t: string, id: number) =>
  call<ConversationDetail>('POST', `/api/staff/support/conversations/${id}/close`, t, {})
export const adminConversations = (t: string, status: string, s?: AbortSignal) =>
  call<PageResponse<ConversationSummary>>(
    'GET',
    `/api/admin/support/conversations?size=50${status ? `&status=${encodeURIComponent(status)}` : ''}`,
    t,
    undefined,
    s,
  )
export const assignConversation = (t: string, id: number, staffId: number) =>
  call<ConversationDetail>('POST', `/api/admin/support/conversations/${id}/assign`, t, { staffId })

/**
 * Server-Sent Events over fetch, so the JWT travels in the Authorization header (never in the URL).
 * Reconnects with a small backoff until the signal is aborted.
 */
export function subscribeSupportEvents(token: string, onEvent: (event: SupportEvent) => void, signal: AbortSignal) {
  let delay = 1000
  const run = async () => {
    while (!signal.aborted) {
      try {
        const response = await fetch(apiUrl('/api/support/events'), {
          headers: { Accept: 'text/event-stream', Authorization: `Bearer ${token}` },
          signal,
        })
        if (response.status === 401 || response.status === 403) return
        if (!response.ok || !response.body) throw new Error('stream')
        delay = 1000
        const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
        let buffer = ''
        for (;;) {
          const { value, done } = await reader.read()
          if (done) break
          buffer += value
          let split = buffer.indexOf('\n\n')
          while (split >= 0) {
            const block = buffer.slice(0, split)
            buffer = buffer.slice(split + 2)
            let name = 'message'
            const data: string[] = []
            for (const line of block.split('\n')) {
              if (line.startsWith('event:')) name = line.slice(6).trim()
              else if (line.startsWith('data:')) data.push(line.slice(5).trimStart())
            }
            if (name === 'support' && data.length) {
              try {
                onEvent(JSON.parse(data.join('\n')) as SupportEvent)
              } catch {
                /* ignore malformed event */
              }
            }
            split = buffer.indexOf('\n\n')
          }
        }
      } catch (error) {
        if (signal.aborted || (error instanceof Error && error.name === 'AbortError')) return
      }
      await new Promise((resolve) => setTimeout(resolve, delay))
      delay = Math.min(delay * 2, 15000)
    }
  }
  void run()
}

export function formatChatTime(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })
}
