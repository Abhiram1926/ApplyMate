import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import App from './App'
import * as authService from './services/authService'
import { TEST_ADMIN, TEST_USER } from './test/testUtils'

// These tests boot the whole app (lazy-loaded pages), which is slow when the full suite runs in parallel.
vi.setConfig({ testTimeout: 15000 })

vi.mock('./services/profileService', () => ({ getPlatformNotice: vi.fn().mockResolvedValue({ announcement: null }), getProfile: vi.fn() }))
vi.mock('./services/adminService', () => ({
  getAdminDashboard: vi.fn().mockResolvedValue({
    cards: { total_users: 3, active_users: 2, inactive_users: 1, users_seen_last_30_days: 2, total_applications: 9, applications_submitted: 7, interviews_scheduled: 1, offers_received: 1, total_ai_requests: 12, platform_errors_30_days: 0 },
    registrations_daily: [], applications_daily: [], ai_requests_daily: [], applications_by_status: [], recent_users: [], recent_activity: [],
  }),
}))
vi.mock('./services/authService')
vi.mock('./services/dashboardService', () => ({
  getDashboardSummary: vi.fn().mockResolvedValue({ total_applications: 0, upcoming: [], recent_applications: [] }),
  getDashboardAnalytics: vi.fn().mockResolvedValue({ applications_over_time: [], status_distribution: [], monthly_activity: [] }),
}))

// App uses BrowserRouter, which reads the real (jsdom) URL, so we set it with history.pushState.
function renderAppAt(path, { loggedIn = true } = {}) {
  if (loggedIn) window.sessionStorage.setItem('applymate.accessToken', 'test-token')
  window.history.pushState({}, '', path)
  return render(<App />)
}

describe('App routing', () => {
  beforeEach(() => {
    window.sessionStorage.clear()
    authService.getMe.mockResolvedValue(TEST_USER)
  })

  it('redirects anonymous visitors to the login page', async () => {
    renderAppAt('/dashboard', { loggedIn: false })
    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/login')
  })

  it('shows the welcome page to anonymous visitors of the site root, with a way to log in', async () => {
    renderAppAt('/', { loggedIn: false })
    expect(await screen.findByRole('heading', { level: 1, name: /welcome to applymate/i })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/welcome')

    await userEvent.click(screen.getByRole('link', { name: /log in to applymate/i }))
    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/login')
  })

  it('sends a logged-in user away from the welcome page', async () => {
    renderAppAt('/welcome')
    expect(await screen.findByRole('heading', { level: 1, name: /^good (morning|afternoon|evening)/i })).toBeInTheDocument()
  })

  it('shows and hides the password', async () => {
    renderAppAt('/login', { loggedIn: false })
    const password = await screen.findByLabelText(/^password/i)
    expect(password).toHaveAttribute('type', 'password')
    await userEvent.click(screen.getByRole('button', { name: 'Show password' }))
    expect(password).toHaveAttribute('type', 'text')
    await userEvent.click(screen.getByRole('button', { name: 'Hide password' }))
    expect(password).toHaveAttribute('type', 'password')
  })

  it('always lands on the dashboard after logging in, even from another page', async () => {
    authService.login.mockResolvedValue({ access_token: 'new-token', user: TEST_USER })
    renderAppAt('/settings', { loggedIn: false })

    await userEvent.type(await screen.findByLabelText(/email/i), 'alice@example.com')
    await userEvent.type(screen.getByLabelText(/^password/i), 'secret123')
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }))

    expect(await screen.findByRole('heading', { level: 1, name: /^good (morning|afternoon|evening)/i })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/dashboard')
    expect(window.sessionStorage.getItem('applymate.accessToken')).toBe('new-token')
  })

  it('shows the server error when login fails', async () => {
    authService.login.mockRejectedValue({ response: { status: 401, data: { error: { code: 'not_authenticated', message: 'Incorrect email or password' } } } })
    renderAppAt('/login', { loggedIn: false })

    await userEvent.type(await screen.findByLabelText(/email/i), 'alice@example.com')
    await userEvent.type(screen.getByLabelText(/^password/i), 'wrong1234')
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Incorrect email or password')
  })

  it('redirects / to the dashboard for a logged-in user', async () => {
    renderAppAt('/')
    expect(await screen.findByRole('heading', { level: 1, name: /^good (morning|afternoon|evening)/i })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/dashboard')
  })

  it('logs out from the user menu, and Buddy greets again on the next login', async () => {
    window.sessionStorage.setItem('applymate.buddyGreeted', '1')
    window.sessionStorage.setItem('applymate.buddySession', 'old-chat')
    renderAppAt('/dashboard')
    await userEvent.click(await screen.findByRole('button', { name: /account menu/i }))
    await userEvent.click(screen.getByRole('menuitem', { name: /log out/i }))
    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument()
    expect(window.sessionStorage.getItem('applymate.accessToken')).toBeNull()
    expect(window.sessionStorage.getItem('applymate.buddyGreeted')).toBeNull()
    expect(window.sessionStorage.getItem('applymate.buddySession')).toBeNull()
  })

  it('the old system status page no longer exists for job seekers', async () => {
    renderAppAt('/status')
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
  })

  it('sends job seekers who open an admin URL back to their dashboard', async () => {
    renderAppAt('/admin/system-status')
    expect(await screen.findByRole('heading', { level: 1, name: /^good (morning|afternoon|evening)/i })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/dashboard')
  })

  it('sends anonymous visitors of admin pages to the admin login', async () => {
    renderAppAt('/admin/users', { loggedIn: false })
    expect(await screen.findByRole('heading', { name: 'Administrator sign in' })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/admin/login')
  })

  it('signs administrators in on the admin login and opens the admin dashboard', async () => {
    authService.login.mockResolvedValue({ access_token: 'admin-token', user: TEST_ADMIN })
    renderAppAt('/admin/login', { loggedIn: false })
    await userEvent.type(await screen.findByLabelText(/email/i), 'admin@example.com')
    await userEvent.type(screen.getByLabelText(/^password/i), 'Admin-pass-123')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in to admin portal' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Platform dashboard' })).toBeInTheDocument()
    expect(authService.login).toHaveBeenCalledWith(expect.objectContaining({ email: 'admin@example.com' }), { portal: 'admin' })
    expect(window.location.pathname).toBe('/admin/dashboard')
    const adminNav = screen.getByRole('navigation', { name: 'Admin' })
    for (const label of ['User Management', 'System Status', 'API Monitoring', 'Database Monitoring', 'Error Logs', 'Platform Settings']) {
      expect(within(adminNav).getByRole('link', { name: label })).toBeInTheDocument()
    }
    expect(screen.queryByRole('link', { name: 'Resume Analyzer' })).not.toBeInTheDocument() // no job-search menu here
  })

  it('keeps administrators out of the job seeker portal', async () => {
    authService.getMe.mockResolvedValue(TEST_ADMIN)
    renderAppAt('/applications')
    expect(await screen.findByRole('heading', { level: 1, name: 'Platform dashboard' })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/admin/dashboard')
  })

  it('tells an administrator who uses the user login where to sign in', async () => {
    authService.login.mockRejectedValue({ response: { status: 403, data: { error: { code: 'use_admin_login', message: 'Administrators sign in on the admin portal.' } } } })
    renderAppAt('/login', { loggedIn: false })
    await userEvent.type(await screen.findByLabelText(/email/i), 'admin@example.com')
    await userEvent.type(screen.getByLabelText(/^password/i), 'Admin-pass-123')
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }))
    expect(await screen.findByRole('link', { name: /admin login/i })).toHaveAttribute('href', '/admin/login')
  })

  it('shows a not-found page for unknown URLs', async () => {
    renderAppAt('/does-not-exist')
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
  })

  it('UI kit form shows validation errors when submitted empty', async () => {
    renderAppAt('/ui-kit')
    await userEvent.click(await screen.findByRole('button', { name: 'Validate form' }))
    expect(screen.getByLabelText(/full name/i)).toHaveAccessibleDescription('Name is required')
    expect(screen.getByLabelText(/^status/i)).toHaveAccessibleDescription('Choose a status')
  })
})
