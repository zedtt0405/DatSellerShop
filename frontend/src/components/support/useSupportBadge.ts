import { useCallback, useEffect, useState } from 'react'
import { getStaffSummary, type StaffSummary } from '../../api/support.ts'
import { useAuth } from '../../auth/auth-context.ts'
import { useSupportEvents } from './useSupportEvents.ts'

/** Waiting chats + unread messages in my chats (STAFF/ADMIN); refreshed by support SSE events. */
export function useSupportBadge(enabled: boolean): StaffSummary | null {
  const { getAccessToken, user } = useAuth()
  const [summary, setSummary] = useState<{ userId: number; value: StaffSummary } | null>(null)
  const userId = user?.id ?? null
  const load = useCallback(() => {
    const token = getAccessToken()
    if (!token || userId == null) return
    void getStaffSummary(token)
      .then((value) => setSummary({ userId, value }))
      .catch(() => undefined)
  }, [getAccessToken, userId])
  useEffect(() => {
    if (enabled) queueMicrotask(load)
  }, [enabled, load])
  useSupportEvents(enabled, load)
  // Never show the previous account's numbers after switching users.
  return enabled && summary && summary.userId === userId ? summary.value : null
}
