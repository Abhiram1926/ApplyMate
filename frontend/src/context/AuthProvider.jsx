import { useCallback, useEffect, useMemo, useState } from 'react'
import { AuthContext } from './AuthContext'
import * as authService from '../services/authService'
import { clearToken, getToken, replaceToken, setToken } from '../services/tokenStorage'
import { setUnauthorizedHandler } from '../services/apiClient'

/*
  Owns "who is logged in" for the whole app.

  On first load: if a token is stored, ask the API "who am I?" (GET /auth/me).
    - success -> authenticated
    - 401     -> token expired; the interceptor clears it -> anonymous
  While that request runs, status is 'loading', so protected pages show a spinner
  instead of flashing the login page.
*/
export const SESSION_EXPIRED_KEY = 'applymate.sessionExpired'

export default function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [status, setStatus] = useState(() => (getToken() ? 'loading' : 'anonymous'))

  // expired: true when the server ended the session (401), so the login page can say why.
  const endSession = useCallback(({ expired = false } = {}) => {
    clearToken()
    try {
      if (expired) window.sessionStorage.setItem(SESSION_EXPIRED_KEY, '1')
    } catch {
      /* ignore */
    }
    // Buddy starts fresh for the next login: a new greeting and a new conversation.
    try {
      ;['applymate.buddyGreeted', 'applymate.buddySaidHello', 'applymate.buddySession'].forEach((key) => window.sessionStorage.removeItem(key))
    } catch {
      /* storage blocked: nothing saved anyway */
    }
    setUser(null)
    setStatus('anonymous')
  }, [])

  // Log out = revoke every token on the SERVER, then forget it here. Even if the API can't be
  // reached, the browser forgets the token.
  const logout = useCallback(async () => {
    try {
      if (getToken()) await authService.logout()
    } catch {
      /* already expired or offline: we still sign out locally */
    }
    endSession()
  }, [endSession])

  // Any 401 from the API anywhere in the app ends the session ("Your session has expired").
  useEffect(() => {
    setUnauthorizedHandler(() => endSession({ expired: true }))
    return () => setUnauthorizedHandler(null)
  }, [endSession])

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
        if (!cancelled) endSession({ expired: true })
      })
    return () => {
      cancelled = true
    }
  }, [endSession])

  const startSession = useCallback((tokenResponse, { remember = false } = {}) => {
    setToken(tokenResponse.access_token, { remember })
    try {
      window.sessionStorage.removeItem(SESSION_EXPIRED_KEY)
    } catch {
      /* ignore */
    }
    setUser(tokenResponse.user)
    setStatus('authenticated')
    return tokenResponse.user
  }, [])

  // portal 'admin' uses the admin login; the server refuses anyone who isn't an administrator.
  const login = useCallback(
    async (credentials, { portal = 'user' } = {}) => startSession(await authService.login(credentials, { portal }), { remember: credentials.remember }),
    [startSession],
  )
  const register = useCallback(async (details) => startSession(await authService.register(details)), [startSession])
  // After a password change the server signs out other sessions and returns a new token for this one.
  const refreshSession = useCallback((tokenResponse) => {
    replaceToken(tokenResponse.access_token)
    setUser(tokenResponse.user)
  }, [])

  const value = useMemo(
    () => ({ user, status, isAdmin: user?.role === 'admin', login, register, logout, refreshSession, setUser }),
    [user, status, login, register, logout, refreshSession],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
