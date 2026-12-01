/*
  Where the access token lives in the browser.

  We use sessionStorage: it survives a page refresh but is cleared when the tab closes,
  and it is NOT sent automatically with requests (unlike cookies), so CSRF attacks don't apply.
  Trade-off: JavaScript on the page can read it, so an XSS bug could steal it.
  Mitigations: React escapes output by default, we never use dangerouslySetInnerHTML,
  and tokens expire after 60 minutes. docs/security.md discusses the httpOnly-cookie alternative.

  Storage can throw (private mode, blocked site data), so every access is wrapped in try/catch.
*/
const KEY = 'applymate.accessToken'

export function getToken() {
  try {
    return window.sessionStorage.getItem(KEY)
  } catch {
    return null
  }
}

export function setToken(token) {
  try {
    window.sessionStorage.setItem(KEY, token)
  } catch {
    /* storage unavailable: the user stays logged in until refresh */
  }
}

export function clearToken() {
  try {
    window.sessionStorage.removeItem(KEY)
  } catch {
    /* ignore */
  }
}
