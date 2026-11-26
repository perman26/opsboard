import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { source } from './source'
import type { Db, User } from './types'

interface Ctx {
  user: User | null
  db: Db | null
  loading: boolean
  error: string | null
  toast: string | null
  canEdit: boolean
  login: (u: User) => void
  logout: () => void
  /** Run a mutation, refresh data, show a toast. Returns false on failure. */
  run: (fn: () => Promise<unknown>, success: string) => Promise<boolean>
  resetDemo: () => Promise<void>
}

const DataContext = createContext<Ctx | null>(null)
const USER_KEY = 'opsboard-user'

export function DataProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() => {
    try {
      const raw = sessionStorage.getItem(USER_KEY)
      return raw ? (JSON.parse(raw) as User) : null
    } catch {
      return null
    }
  })
  const [db, setDb] = useState<Db | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      setDb(await source.loadAll())
      setError(null)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (user) void refresh()
  }, [user, refresh])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 2800)
    return () => clearTimeout(t)
  }, [toast])

  const value = useMemo<Ctx>(
    () => ({
      user,
      db,
      loading,
      error,
      toast,
      canEdit: user?.role === 'Admin',
      login: (u) => {
        try {
          sessionStorage.setItem(USER_KEY, JSON.stringify(u))
        } catch {
          /* ignore */
        }
        setUser(u)
      },
      logout: () => {
        try {
          sessionStorage.removeItem(USER_KEY)
        } catch {
          /* ignore */
        }
        setUser(null)
        setDb(null)
      },
      run: async (fn, success) => {
        try {
          await fn()
          await refresh()
          setToast(success)
          return true
        } catch (e) {
          setToast(`⚠ ${(e as Error).message}`)
          return false
        }
      },
      resetDemo: async () => {
        await source.reset?.()
        await refresh()
        setToast('Demo data reset')
      },
    }),
    [user, db, loading, error, toast, refresh],
  )

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>
}

export function useData() {
  const ctx = useContext(DataContext)
  if (!ctx) throw new Error('useData must be used inside DataProvider')
  return ctx
}
