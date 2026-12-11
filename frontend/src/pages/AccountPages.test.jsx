import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { vi } from 'vitest'
import ForgotPasswordPage from './ForgotPasswordPage'
import ResetPasswordPage from './ResetPasswordPage'
import ProfilePage from './ProfilePage'
import * as authService from '../services/authService'
import * as profileService from '../services/profileService'
import { TestProviders } from '../test/testUtils'

vi.mock('../services/authService')
vi.mock('../services/profileService')

function renderAt(path, element, auth = { status: 'anonymous', user: null }) {
  return render(
    <TestProviders auth={auth}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="*" element={element} />
        </Routes>
      </MemoryRouter>
    </TestProviders>,
  )
}

describe('Forgot password', () => {
  it('always shows the same neutral confirmation', async () => {
    authService.forgotPassword.mockResolvedValue({ message: 'If an account exists for that e-mail, a reset link is on its way.' })
    renderAt('/forgot-password', <ForgotPasswordPage />)
    await userEvent.type(screen.getByLabelText(/email/i), 'alice@example.com')
    await userEvent.click(screen.getByRole('button', { name: /send|reset/i }))
    expect(authService.forgotPassword).toHaveBeenCalledWith('alice@example.com')
    expect(await screen.findByText(/if an account exists/i)).toBeInTheDocument()
  })
})

describe('Reset password', () => {
  it('sets a new password with the token from the link', async () => {
    authService.resetPassword.mockResolvedValue({ message: 'ok' })
    renderAt('/reset-password?token=abc123', <ResetPasswordPage />)
    await userEvent.type(screen.getByLabelText(/^new password/i), 'brandnew123')
    await userEvent.type(screen.getByLabelText(/confirm new password/i), 'brandnew123')
    await userEvent.click(screen.getByRole('button', { name: 'Save new password' }))
    expect(authService.resetPassword).toHaveBeenCalledWith({ token: 'abc123', newPassword: 'brandnew123' })
    expect(await screen.findByRole('heading', { name: 'Password changed' })).toBeInTheDocument()
  })

  it('checks that both passwords match before calling the server', async () => {
    renderAt('/reset-password?token=abc123', <ResetPasswordPage />)
    await userEvent.type(screen.getByLabelText(/^new password/i), 'brandnew123')
    await userEvent.type(screen.getByLabelText(/confirm new password/i), 'brandnew124')
    await userEvent.click(screen.getByRole('button', { name: 'Save new password' }))
    expect(screen.getByLabelText(/confirm new password/i)).toHaveAccessibleDescription(/do not match/i)
    expect(authService.resetPassword).not.toHaveBeenCalled()
  })

  it('explains an incomplete link', () => {
    renderAt('/reset-password', <ResetPasswordPage />)
    expect(screen.getByRole('alert')).toHaveTextContent(/incomplete/i)
  })
})

describe('My Profile', () => {
  const EMPTY = { headline: null, location: null, phone: null, linkedin_url: null, portfolio_url: null, summary: null, skills: [], education: [], experience: [], preferences: {}, updated_at: null }

  it('loads, edits and saves skills, education and preferences', async () => {
    profileService.getProfile.mockResolvedValue(EMPTY)
    profileService.saveProfile.mockImplementation(async (data) => ({ ...data, updated_at: '2026-12-11T10:00:00Z' }))
    renderAt('/profile', <ProfilePage />, {})

    await userEvent.type(await screen.findByLabelText('Headline'), 'Frontend developer')
    const skills = screen.getByLabelText('Skills')
    await userEvent.type(skills, 'React{Enter}FastAPI,')
    expect(screen.getByRole('button', { name: 'Remove React' })).toBeInTheDocument()

    await userEvent.click(within(screen.getByText('Education').closest('.rounded-2xl')).getByRole('button', { name: 'Add' }))
    await userEvent.type(screen.getByLabelText(/school or university/i), 'JNTU')
    await userEvent.type(screen.getByLabelText('Start year'), '2020')
    await userEvent.click(screen.getByRole('button', { name: 'Remote' }))
    await userEvent.click(screen.getByRole('button', { name: 'Save profile' }))

    expect(profileService.saveProfile).toHaveBeenCalledWith(
      expect.objectContaining({
        headline: 'Frontend developer',
        skills: ['React', 'FastAPI'],
        education: [expect.objectContaining({ school: 'JNTU', start_year: 2020, end_year: null })],
        preferences: expect.objectContaining({ work_modes: ['remote'], salary_min: null }),
      }),
    )
    expect(await screen.findByText('Profile saved')).toBeInTheDocument()
  })

  it('refuses an invalid year without calling the server', async () => {
    profileService.getProfile.mockResolvedValue({ ...EMPTY, education: [{ school: 'JNTU', start_year: null }] })
    renderAt('/profile', <ProfilePage />, {})
    await userEvent.type(await screen.findByLabelText('Start year'), '20')
    await userEvent.click(screen.getByRole('button', { name: 'Save profile' }))
    expect(screen.getByLabelText('Start year')).toHaveAccessibleDescription(/enter a year/i)
    expect(profileService.saveProfile).not.toHaveBeenCalled()
  })
})
