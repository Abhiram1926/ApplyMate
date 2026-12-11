import axios from 'axios'
import { clearToken, getToken } from './tokenStorage'

/*
  One shared Axios instance for the whole app.

  INTERCEPTORS are functions Axios runs on every request/response:
    - request:  attach "Authorization: Bearer <token>" automatically
    - response: if the API says 401 (token expired/invalid), clear the token and
                notify the AuthProvider so it can log the user out and show the login page.

  VITE_API_BASE_URL comes from frontend/.env. Only VITE_* variables reach browser code,
  and they are PUBLIC: never put secrets there.
*/
const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api/v1',
  timeout: 20000,
})

apiClient.interceptors.request.use((config) => {
  const token = getToken()
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

let unauthorizedHandler = null

// The AuthProvider registers what to do on 401 (avoids a circular import between the two files).
export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler
}

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const isAuthAttempt = /\/auth\/(login|admin\/login|register|logout|reset-password|forgot-password)$/.test(error.config?.url ?? '')
    if (error.response?.status === 401 && !isAuthAttempt) {
      clearToken()
      unauthorizedHandler?.()
    }
    return Promise.reject(error) // still let the caller handle the error
  },
)

export default apiClient
