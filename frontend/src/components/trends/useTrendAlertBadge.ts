import { useCallback, useEffect, useState } from 'react'
import { getUnreadCount } from '../../api/trendIntel.ts'
import { useAuth } from '../../auth/auth-context.ts'

/** Fired by the alerts page after notifications are read, so the avatar badge refreshes at once. */
export const TREND_ALERTS_CHANGED = 'datsellershop:trend-alerts-changed'

/** Unread ADMIN trend notifications; polled every minute and keyed by user so a previous account's count never shows. */
export function useTrendAlertBadge(enabled: boolean): number {
  const { getAccessToken, user } = useAuth()
  const userId = user?.id ?? null
  const [state, setState] = useState<{ userId: number; unread: number } | null>(null)
  const load = useCallback(() => {
    const token = getAccessToken()
    if (!token || userId == null) return
    void getUnreadCount(token)
      .then((r) => setState({ userId, unread: r.unread }))
      .catch(() => undefined)
  }, [getAccessToken, userId])
  useEffect(() => {
    if (!enabled) return
    queueMicrotask(load)
    const timer = window.setInterval(load, 60_000)
    window.addEventListener(TREND_ALERTS_CHANGED, load)
    window.addEventListener('focus', load)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener(TREND_ALERTS_CHANGED, load)
      window.removeEventListener('focus', load)
    }
  }, [enabled, load])
  return enabled && state && state.userId === userId ? state.unread : 0
}
