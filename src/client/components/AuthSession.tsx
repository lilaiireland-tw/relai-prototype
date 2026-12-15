import OfflineReview from './OfflineReview'
import { onAccountChange, setOwner, suspendOwner } from '../lib/offline'
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, Navigate, Outlet, useNavigate } from 'react-router'
import { ApiError, apiClient, type AuthUser } from '../lib/api'

type AuthState =
 | { status: 'loading' | 'unauthenticated' | 'error'; user: null }
 | { status: 'authenticated'; user: AuthUser }
const AuthSession = createContext<{
 state: AuthState
 notice: string
 retry: () => Promise<void>
 login: (username: string, password: string) => Promise<void>
 changePassword: (currentPassword: string, newPassword: string) => Promise<void>
 logout: () => Promise<void>
} | null>(null)

export function AuthSessionProvider({ children }: { children: ReactNode }) {
 const [state, setState] = useState<AuthState>({ status: 'loading', user: null })
 const [offline, setOffline] = useState(!navigator.onLine)
 const [notice, setNotice] = useState('')
 const generation = useRef(0)
 const refreshGeneration = useRef(0)
 const navigate = useNavigate()
 const retry = useCallback(async () => {
  const current = ++generation.current
  setOffline(false)
  setState({ status: 'loading', user: null })
  try {
   const { user } = await apiClient.me()
   if (current === generation.current) setState({ status: 'authenticated', user })
  } catch (error) {
   if (current === generation.current && error instanceof ApiError && error.kind === 'network' && !navigator.onLine) setOffline(true)
   if (current === generation.current) setState({ status: error instanceof ApiError && error.status === 401 ? 'unauthenticated' : 'error', user: null })
  }
 }, [])
 const refresh = useCallback(async () => {
  // Background checks must not invalidate an in-flight auth mutation.
  const current = generation.current
  const request = ++refreshGeneration.current
  try {
   const { user } = await apiClient.me()
   if (current === generation.current && request === refreshGeneration.current) setState({ status: 'authenticated', user })
  } catch (error) {
   if (current === generation.current && request === refreshGeneration.current && error instanceof ApiError && error.status === 401) {
    ++generation.current
    setState({ status: 'unauthenticated', user: null })
   }
   // Transient failures retain the authenticated UI; protected APIs still enforce 401s.
  }
 }, [])
 useEffect(() => {
  const unsubscribe = apiClient.onUnauthorized(() => {
   ++generation.current
   setState({ status: 'unauthenticated', user: null })
  })
  const reconnect = () => { void retry() }
  const disconnect = () => setOffline(true)
  const reset = onAccountChange(() => window.location.reload())
  window.addEventListener('online', reconnect)
  window.addEventListener('offline', disconnect)
  if (navigator.onLine) reconnect()
  return () => {
   ++generation.current
   unsubscribe()
   reset()
   window.removeEventListener('online', reconnect)
   window.removeEventListener('offline', disconnect)
  }
 }, [retry])
 useEffect(() => {
  if (state.status === 'authenticated' && !state.user.must_change_password) void setOwner(state.user.id)
  else if (state.status !== 'loading') void suspendOwner()
 }, [state])
 // Recheck session and password requirements when returning to the app.
 useEffect(() => {
  if (state.status !== 'authenticated') return
  const check = () => { void refresh() }
  window.addEventListener('focus', check)
  return () => window.removeEventListener('focus', check)
 }, [state.status, refresh])
 if (offline) return <OfflineReview reconnect={() => void retry()} />
 return <AuthSession.Provider value={{ state, notice, retry,
  async login(username, password) {
   const current = ++generation.current
   setState({ status: 'loading', user: null })
   try {
    const { user } = await apiClient.login({ username, password })
    if (current !== generation.current) return
    setNotice('')
    setState({ status: 'authenticated', user })
    void navigate(user.must_change_password ? '/change-password' : '/home', { replace: true })
   } catch (error) {
    if (current === generation.current) setState({ status: 'unauthenticated', user: null })
    throw error
   }
  },
  async changePassword(currentPassword, newPassword) {
   let current = ++generation.current
   await apiClient.changePassword({ current_password: currentPassword, new_password: newPassword })
   if (current !== generation.current) return
   // Discard background checks started before the password mutation completed.
   current = ++generation.current
   setState({ status: 'loading', user: null })
   let user: AuthUser
   try { ({ user } = await apiClient.me()) }
   catch (error) {
    if (current === generation.current) setState({ status: error instanceof ApiError && error.status === 401 ? 'unauthenticated' : 'error', user: null })
    throw error
   }
   if (current !== generation.current) return
   setState({ status: 'authenticated', user })
   if (user.must_change_password) throw new Error('Password change was not confirmed')
   void navigate('/home', { replace: true })
  },
  async logout() {
   setOwner(null)
   const current = ++generation.current
   setState({ status: 'loading', user: null })
   try { await apiClient.logout(); if (current === generation.current) setNotice('') }
   catch { if (current === generation.current) setNotice('無法確認伺服器登出，請稍後重試。') }
   finally {
    if (current === generation.current) {
     setState({ status: 'unauthenticated', user: null })
     void navigate('/login', { replace: true })
    }
   }
  },
 }}>{children}</AuthSession.Provider>
}
export function useAuthSession() {
 const session = useContext(AuthSession)
 if (!session) throw new Error('AuthSessionProvider is required')
 return session
}
export function RequireAuth() {
 const { state, retry } = useAuthSession()
 if (state.status === 'loading') return <p role="status" className="p-8">正在確認登入狀態…</p>
 if (state.status === 'error') return <section className="p-8">
  <p role="alert">無法確認登入狀態，請重試。</p>
  <button type="button" onClick={() => void retry()}>重試</button>
  <Link to="/login">前往登入</Link>
 </section>
 if (state.status === 'unauthenticated') return <Navigate to="/login" replace />
 return <Outlet />
}
export function RequirePasswordChanged() {
 const { state } = useAuthSession()
 if (state.status !== 'authenticated') return null
 return state.user.must_change_password ? <Navigate to="/change-password" replace /> : <Outlet />
}
