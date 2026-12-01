import axios from 'axios'

/*
  One shared Axios instance for the whole app.
  Every service file (applicationsService, authService, ...) imports this,
  so the base URL, timeout and (later) the auth token live in ONE place.

  VITE_API_BASE_URL comes from frontend/.env. Only variables that start with
  VITE_ are exposed to browser code — never put secrets in them.
*/
const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api/v1',
  timeout: 10000,
  headers: { 'Content-Type': 'application/json' },
})

export default apiClient
