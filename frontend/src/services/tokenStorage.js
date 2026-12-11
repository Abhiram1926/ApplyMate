/*
  Where the access token lives in the browser.

  Default: sessionStorage. It survives a page refresh but is cleared when the tab closes,
  and it is NOT sent automatically with requests (unlike cookies), so CSRF attacks don't apply.
  "Remember me": localStorage instead, so you stay signed in after closing the browser
  (the server gives that token a longer life: 30 days for users, 8 hours for admins).
  Trade-off: JavaScript on the page can read either, so an XSS bug could steal it.
  Mitigations: React escapes output by default, we never use dangerouslySetInnerHTML,
  tokens expire, and logout revokes every token on the server. docs/security.md discusses
  the httpOnly-cookie alternative.

  Storage can throw (private mode, blocked site data), so every access is wrapped in try/catch.
*/
const KEY = 'applymate.accessToken'
const stores = () => {
  try {
    return [window.sessionStorage, window.localStorage]
  } catch {
    return []
  }
}

export function getToken() {
  for (const store of stores()) {
    try {
      const token = store.getItem(KEY)
      if (token) return token
    } catch {
      /* this store is unavailable */
    }
  }
  return null
}

export function setToken(token, { remember = false } = {}) {
  clearToken()
  try {
    ;(remember ? window.localStorage : window.sessionStorage).setItem(KEY, token)
  } catch {
    /* storage unavailable: the user stays logged in until refresh */
  }
}

// Keep the same storage (session or remembered) when a token is refreshed, e.g. after a password change.
export function replaceToken(token) {
  let remembered = false
  try {
    remembered = Boolean(window.localStorage.getItem(KEY))
  } catch {
    /* ignore */
  }
  setToken(token, { remember: remembered })
}

export function clearToken() {
  for (const store of stores()) {
    try {
      store.removeItem(KEY)
    } catch {
      /* ignore */
    }
  }
}
