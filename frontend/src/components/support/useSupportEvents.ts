import { useEffect, useRef } from 'react'
import { subscribeSupportEvents, type SupportEvent } from '../../api/support.ts'
import { useAuth } from '../../auth/auth-context.ts'

/** Subscribes to support chat SSE while signed in; the latest handler is always used. */
export function useSupportEvents(enabled: boolean, onEvent: (event: SupportEvent) => void) {
  const { getAccessToken, user } = useAuth()
  const handler = useRef(onEvent)
  useEffect(() => {
    handler.current = onEvent
  })
  const userId = user?.id ?? null
  useEffect(() => {
    const token = getAccessToken()
    if (!enabled || !token || userId == null) return
    const controller = new AbortController()
    subscribeSupportEvents(token, (event) => handler.current(event), controller.signal)
    return () => controller.abort()
  }, [enabled, getAccessToken, userId])
}
