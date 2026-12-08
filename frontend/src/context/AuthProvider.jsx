import { useCallback, useEffect, useMemo, useState } from 'react'
import { AuthContext } from './AuthContext'
import * as authService from '../services/authService'
import { clearToken, getToken, setToken } from '../services/tokenStorage'
import { setUnauthorizedHandler } from '../services/apiClient'

/*
  Owns "who is logged in" for the whole app.

  On first load: if a token is stored, ask the API "who am I?" (GET /auth/me).
    - success -> authenticated
    - 401     -> token expired; the interceptor clears it -> anonymous
  While that request runs, status is 'loading', so protected pages show a spinner
  instead of flashing the login page.
*/
export default function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [status, setStatus] = useState(() => (getToken() ? 'loading' : 'anonymous'))

  const logout = useCallback(() => {
    clearToken()
    // Buddy starts fresh for the next login: a new greeting and a new conversation.
    try {
      ;['applymate.buddyGreeted', 'applymate.buddySaidHello', 'applymate.buddySession'].forEach((key) => window.sessionStorage.removeItem(key))
    } catch {
      /* storage blocked: nothing saved anyway */
    }
    setUser(null)
    setStatus('anonymous')
  }, [])

  // Any 401 from the API anywhere in the app logs the user out.
  useEffect(() => {
    setUnauthorizedHandler(logout)
    return () => setUnauthorizedHandler(null)
  }, [logout])

  useEffect(() => {
    if (!getToken()) return
    let cancelled = false
    authService
      .getMe()
      .then((me) => {
        if (cancelled) return
        setUser(me)
        setStatus('authenticated')
      })
      .catch(() => {
        if (!cancelled) logout()
      })
    return () => {
      cancelled = true
    }
  }, [logout])

  const startSession = useCallback((tokenResponse) => {
    setToken(tokenResponse.access_token)
    setUser(tokenResponse.user)
    setStatus('authenticated')
    return tokenResponse.user
  }, [])

  const login = useCallback(async (credentials) => startSession(await authService.login(credentials)), [startSession])
  const register = useCallback(async (details) => startSession(await authService.register(details)), [startSession])

  const value = useMemo(
    () => ({ user, status, login, register, logout, setUser }),
    [user, status, login, register, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
