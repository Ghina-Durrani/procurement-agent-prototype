import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { USERS } from '@/sim/company'
import type { HumanAction, ProcurementRequest, User } from '@/sim/types'
import { act as actOn, createRequest } from '@/sim/workflow'

// In-browser state for the prototype. Nothing is sent to a server.

type Store = {
  user: User
  setUserId: (id: string) => void
  requests: ProcurementRequest[]
  submit: (scenarioId: string, text?: string) => ProcurementRequest
  act: (requestId: string, action: HumanAction) => string | undefined
  reset: () => void
}

const KEY = 'procurement-prototype-v1'
const Ctx = createContext<Store | null>(null)

function load(): { userId: string; requests: ProcurementRequest[] } {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return JSON.parse(raw)
  } catch {
    /* storage unavailable: start fresh */
  }
  return { userId: USERS[0].id, requests: [] }
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const initial = useMemo(() => load(), [])
  const [userId, setUserId] = useState(initial.userId)
  const [requests, setRequests] = useState<ProcurementRequest[]>(initial.requests)

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify({ userId, requests }))
    } catch {
      /* ignore */
    }
  }, [userId, requests])

  const submit = useCallback(
    (scenarioId: string, text?: string) => {
      const n = 1001 + requests.length
      const r = createRequest(`PR-${n}`, scenarioId, text)
      setRequests((prev) => [r, ...prev])
      return r
    },
    [requests.length],
  )

  const act = useCallback(
    (requestId: string, action: HumanAction) => {
      const current = requests.find((r) => r.id === requestId)
      if (!current) return 'Request not found.'
      const res = actOn(current, userId, action)
      setRequests((prev) => prev.map((r) => (r.id === requestId ? res.request : r)))
      return res.error
    },
    [requests, userId],
  )

  const reset = useCallback(() => {
    setRequests([])
    setUserId(USERS[0].id)
  }, [])

  const user = USERS.find((u) => u.id === userId) ?? USERS[0]
  return (
    <Ctx.Provider value={{ user, setUserId, requests, submit, act, reset }}>{children}</Ctx.Provider>
  )
}

export function useStore() {
  const s = useContext(Ctx)
  if (!s) throw new Error('StoreProvider missing')
  return s
}
