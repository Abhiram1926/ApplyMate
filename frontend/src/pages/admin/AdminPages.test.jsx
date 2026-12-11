import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { vi } from 'vitest'
import AdminUsersPage from './AdminUsersPage'
import AdminSystemStatusPage from './AdminSystemStatusPage'
import AdminSettingsPage from './AdminSettingsPage'
import AdminLogsPage from './AdminLogsPage'
import AdminReportsPage from './AdminReportsPage'
import * as adminService from '../../services/adminService'
import { TEST_ADMIN, TestProviders } from '../../test/testUtils'

vi.mock('../../services/adminService')

function renderPage(page) {
  return render(
    <TestProviders auth={{ user: TEST_ADMIN }}>
      <MemoryRouter>{page}</MemoryRouter>
    </TestProviders>,
  )
}

const BOB = {
  id: 'u-bob',
  full_name: 'Bob Builder',
  email: 'bob@example.com',
  role: 'user',
  is_active: true,
  created_at: '2026-11-02T10:00:00Z',
  last_seen_at: null,
  applications: 4,
  resumes: 1,
}
const BOB_DETAIL = {
  ...BOB,
  target_role: 'Frontend Developer',
  applications_by_status: [{ status: 'applied', count: 3 }, { status: 'interview', count: 1 }],
  companies: 2,
  interviews: 1,
  upcoming_interviews: 1,
  chat_sessions: 0,
  ai_requests: 5,
  ai_tokens: 1200,
  last_application_at: '2026-12-01T10:00:00Z',
}

describe('Admin: user management', () => {
  beforeEach(() => {
    adminService.listUsers.mockResolvedValue({ items: [BOB], total: 1, page: 1, page_size: 20 })
    adminService.getUserDetail.mockResolvedValue(BOB_DETAIL)
  })

  it('lists users and filters by search and status on the server', async () => {
    renderPage(<AdminUsersPage />)
    expect(await screen.findByText('Bob Builder')).toBeInTheDocument()
    expect(screen.getByText('bob@example.com')).toBeInTheDocument()

    await userEvent.type(screen.getByRole('searchbox', { name: /search users/i }), 'bob')
    await waitFor(() => expect(adminService.listUsers).toHaveBeenLastCalledWith(expect.objectContaining({ search: 'bob', page: 1 })))
  })

  it('deactivates an account from the detail view', async () => {
    adminService.setUserActive.mockResolvedValue({ ...BOB_DETAIL, is_active: false })
    renderPage(<AdminUsersPage />)
    await userEvent.click(await screen.findByRole('button', { name: 'View Bob Builder' }))
    const dialog = await screen.findByRole('dialog')
    expect(await within(dialog).findByText('Target: Frontend Developer')).toBeInTheDocument()

    await userEvent.click(within(dialog).getByRole('button', { name: 'Deactivate' }))
    expect(adminService.setUserActive).toHaveBeenCalledWith('u-bob', false)
    expect(await within(dialog).findByRole('button', { name: 'Activate' })).toBeInTheDocument()
  })

  it('only deletes after the exact e-mail is typed', async () => {
    adminService.deleteUser.mockResolvedValue()
    renderPage(<AdminUsersPage />)
    await userEvent.click(await screen.findByRole('button', { name: 'View Bob Builder' }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(await within(dialog).findByRole('button', { name: 'Delete account' }))

    const confirm = within(dialog).getByRole('button', { name: 'Delete permanently' })
    expect(confirm).toBeDisabled()
    await userEvent.type(within(dialog).getByLabelText(/type bob@example.com to confirm/i), 'bob@example.co')
    expect(confirm).toBeDisabled()
    await userEvent.type(within(dialog).getByLabelText(/type bob@example.com to confirm/i), 'm')
    expect(confirm).toBeEnabled()
    await userEvent.click(confirm)
    expect(adminService.deleteUser).toHaveBeenCalledWith('u-bob', 'bob@example.com')
  })

  it('never offers actions on administrator accounts', async () => {
    adminService.getUserDetail.mockResolvedValue({ ...BOB_DETAIL, role: 'admin' })
    renderPage(<AdminUsersPage />)
    await userEvent.click(await screen.findByRole('button', { name: 'View Bob Builder' }))
    const dialog = await screen.findByRole('dialog')
    expect(await within(dialog).findByText(/managed on the server/i)).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: 'Delete account' })).not.toBeInTheDocument()
  })

  it('shows a one-time reset link the admin can copy', async () => {
    adminService.createResetLink.mockResolvedValue({ reset_url: 'https://app.example/reset-password?token=abc', expires_at: '2026-12-11T12:00:00Z' })
    renderPage(<AdminUsersPage />)
    await userEvent.click(await screen.findByRole('button', { name: 'View Bob Builder' }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(await within(dialog).findByRole('button', { name: 'Create reset link' }))
    expect(await within(dialog).findByText('https://app.example/reset-password?token=abc')).toBeInTheDocument()
  })
})

describe('Admin: monitoring pages', () => {
  it('shows every system check and flags problems', async () => {
    const ok = (detail) => ({ ok: true, detail, latency_ms: 3 })
    adminService.getSystemStatus.mockResolvedValue({
      checked_at: '2026-12-11T10:00:00Z',
      overall: 'degraded',
      checks: {
        backend: ok('FastAPI (production)'),
        database: ok('Connected'),
        pgvector: ok('pgvector 0.8.0'),
        authentication: ok('Tokens sign and verify'),
        ai_service: { ok: false, detail: '5 calls in 24 h, 5 failed', latency_ms: 4 },
        frontend: ok('HTTP 200'),
        email: ok('Not configured: admins create reset links'),
      },
      last_hour: { requests: 120, server_errors: 2, error_rate: 0.0167, p50_ms: 40, p95_ms: 300 },
      last_successful_ai_call: null,
    })
    renderPage(<AdminSystemStatusPage />)
    expect(await screen.findByText('Some systems need attention')).toBeInTheDocument()
    expect(screen.getByText('5 calls in 24 h, 5 failed')).toBeInTheDocument()
    expect(screen.getAllByText('Working')).toHaveLength(6)
    expect(screen.getByText('Problem')).toBeInTheDocument()
  })

  it('filters logs by category', async () => {
    adminService.getLogs.mockResolvedValue({
      items: [{ id: 's1', created_at: '2026-12-11T09:00:00Z', category: 'auth', level: 'warning', event: 'login_failed', message: 'Failed sign-in (wrong password)', route: '/api/v1/auth/login' }],
      total: 1,
      page: 1,
      page_size: 25,
    })
    renderPage(<AdminLogsPage />)
    expect(await screen.findByText('Failed sign-in (wrong password)')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('combobox', { name: 'Category' }))
    await userEvent.click(screen.getByRole('option', { name: 'Authentication' }))
    await waitFor(() => expect(adminService.getLogs).toHaveBeenLastCalledWith(expect.objectContaining({ category: 'auth', page: 1 })))
  })

  it('downloads a CSV report', async () => {
    const period = { current: 2, previous: 1 }
    adminService.getReports.mockResolvedValue({
      days: 30,
      new_users: period,
      new_applications: period,
      new_resumes: period,
      interviews_scheduled: period,
      ai_requests: period,
      server_errors: { current: 0, previous: 3 },
      applications: { total: 9, by_status: [], engagement: { interview_rate: 0.2, offer_rate: 0.1 } },
    })
    adminService.downloadReport.mockResolvedValue('applymate-users-2026-12-11.csv')
    renderPage(<AdminReportsPage />)
    expect(await screen.findAllByText('+100%')).toHaveLength(5)
    expect(screen.getByText('-100%')).toBeInTheDocument() // server errors went from 3 to 0
    await userEvent.click(screen.getByRole('button', { name: 'Download users CSV' }))
    expect(adminService.downloadReport).toHaveBeenCalledWith('users')
    expect(await screen.findByText(/Downloaded applymate-users/)).toBeInTheDocument()
  })
})

describe('Admin: platform settings', () => {
  it('saves switches, limit and announcement', async () => {
    const view = {
      settings: { registration_open: true, ai_features_enabled: true, ai_daily_token_limit_per_user: null, user_announcement: '' },
      configuration: {
        environment: 'production',
        ai_configured: true,
        ai_model: 'gemini-x',
        ai_backup_model: 'gemini-y',
        embedding_model: 'embed',
        default_daily_token_limit: 200000,
        ai_rate_limit_per_minute: 10,
        email_configured: false,
        user_session_minutes: 60,
        remember_me_days: 30,
        admin_session_minutes: 30,
        log_retention_days: 30,
      },
    }
    adminService.getPlatformSettings.mockResolvedValue(view)
    adminService.updatePlatformSettings.mockImplementation(async (changes) => ({ ...view, settings: { ...view.settings, ...changes } }))
    renderPage(<AdminSettingsPage />)

    await userEvent.click(await screen.findByRole('switch', { name: /allow new registrations/i }))
    await userEvent.type(screen.getByLabelText(/daily ai token limit/i), '5000')
    await userEvent.type(screen.getByLabelText('Message'), 'Maintenance on Sunday')
    await userEvent.click(screen.getByRole('button', { name: 'Save settings' }))

    expect(adminService.updatePlatformSettings).toHaveBeenCalledWith({
      registration_open: false,
      ai_features_enabled: true,
      user_announcement: 'Maintenance on Sunday',
      ai_daily_token_limit_per_user: 5000,
    })
  })
})
