import { vi } from 'vitest'
import { AuthContext } from '../context/AuthContext'
import ToastProvider from '../context/ToastProvider'

export const TEST_USER = {
  id: '11111111-1111-1111-1111-111111111111',
  email: 'alice@example.com',
  full_name: 'Alice Smith',
  target_role: null,
  created_at: '2026-11-01T10:00:00Z',
}

// Provides a fake logged-in user (override any field via `auth`) plus the toast system.
export function TestProviders({ children, auth = {} }) {
  const value = {
    user: TEST_USER,
    status: 'authenticated',
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    setUser: vi.fn(),
    ...auth,
  }
  return (
    <ToastProvider>
      <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
    </ToastProvider>
  )
}
