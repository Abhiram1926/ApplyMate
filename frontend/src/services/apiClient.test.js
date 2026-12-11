import { vi } from 'vitest'
import apiClient, { setUnauthorizedHandler } from './apiClient'
import { TEMPORARY_PROBLEM, getErrorMessage, getFieldErrors } from '../utils/apiError'

/*
  We replace Axios's "adapter" (the part that really sends HTTP) with a fake,
  so we can inspect outgoing requests and fake responses without a server.
*/
function fakeAdapter(status, data = {}) {
  return vi.fn(async (config) => {
    const response = { status, data, headers: {}, config, statusText: '' }
    if (status >= 400) {
      const error = new Error(`Request failed with status ${status}`)
      error.config = config
      error.response = response
      throw error
    }
    return response
  })
}

describe('apiClient', () => {
  beforeEach(() => window.sessionStorage.clear())

  it('attaches the stored token as a Bearer header', async () => {
    window.sessionStorage.setItem('applymate.accessToken', 'abc123')
    const adapter = fakeAdapter(200, { ok: true })
    await apiClient.get('/auth/me', { adapter })
    expect(adapter.mock.calls[0][0].headers.Authorization).toBe('Bearer abc123')
  })

  it('sends no Authorization header when logged out', async () => {
    const adapter = fakeAdapter(200)
    await apiClient.get('/health', { adapter })
    expect(adapter.mock.calls[0][0].headers.Authorization).toBeUndefined()
  })

  it('clears the token and calls the unauthorized handler on 401', async () => {
    window.sessionStorage.setItem('applymate.accessToken', 'expired')
    const onUnauthorized = vi.fn()
    setUnauthorizedHandler(onUnauthorized)

    await expect(apiClient.get('/applications', { adapter: fakeAdapter(401) })).rejects.toBeTruthy()
    expect(onUnauthorized).toHaveBeenCalledTimes(1)
    expect(window.sessionStorage.getItem('applymate.accessToken')).toBeNull()
    setUnauthorizedHandler(null)
  })

  it('does not log out on a failed login attempt', async () => {
    const onUnauthorized = vi.fn()
    setUnauthorizedHandler(onUnauthorized)
    await expect(apiClient.post('/auth/login', {}, { adapter: fakeAdapter(401) })).rejects.toBeTruthy()
    expect(onUnauthorized).not.toHaveBeenCalled()
    setUnauthorizedHandler(null)
  })
})

describe('apiError helpers', () => {
  it('reads the backend error message, network errors and fallbacks', () => {
    expect(getErrorMessage({ response: { data: { error: { message: 'Nope' } } } })).toBe('Nope')
    expect(getErrorMessage({ request: {} })).toBe(TEMPORARY_PROBLEM)
    expect(getErrorMessage({ response: { status: 500, data: { detail: 'Traceback: secret internals' } } })).toBe(TEMPORARY_PROBLEM)
    expect(getErrorMessage({}, 'Fallback')).toBe('Fallback')
  })

  it('maps validation details to fields', () => {
    const error = { response: { data: { error: { details: [{ field: 'email', message: 'Value error, bad email' }, { field: null, message: 'x' }] } } } }
    expect(getFieldErrors(error)).toEqual({ email: 'bad email' })
  })
})
