import { vi } from 'vitest'
import { AuthContext } from '../context/AuthContext'
import ToastProvider from '../context/ToastProvider'

export const TEST_USER = {
  id: '11111111-1111-1111-1111-111111111111',
  email: 'alice@example.com',
  full_name: 'Alice Smith',
  target_role: null,
  role: 'user',
  created_at: '2026-11-01T10:00:00Z',
}

export const TEST_ADMIN = { ...TEST_USER, id: '22222222-2222-2222-2222-222222222222', email: 'admin@example.com', full_name: 'Ada Admin', role: 'admin' }

// Provides a fake logged-in user (override any field via `auth`) plus the toast system.
export function TestProviders({ children, auth = {} }) {
  const value = {
    user: TEST_USER,
    status: 'authenticated',
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    setUser: vi.fn(),
    refreshSession: vi.fn(),
    ...auth,
  }
  return (
    <ToastProvider>
      <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
    </ToastProvider>
  )
}

// Pick an option in our custom Dropdown (the replacement for native <select>):
// open it, then click the option with that value.
export async function chooseOption(user, trigger, value) {
  await user.click(trigger)
  const option = document.querySelector(`[role="option"][data-value="${CSS.escape(String(value))}"]`)
  if (!option) throw new Error(`No option with value "${value}"`)
  await user.click(option)
}
