import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { vi } from 'vitest'
import RegisterPage from './RegisterPage'
import { TestProviders } from '../test/testUtils'

function renderPage(register) {
  return render(
    <TestProviders auth={{ status: 'anonymous', user: null, register }}>
      <MemoryRouter initialEntries={['/register']}>
        <Routes>
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/dashboard" element={<p>Dashboard page</p>} />
        </Routes>
      </MemoryRouter>
    </TestProviders>,
  )
}

async function fill({ name = 'Alice Smith', email = 'alice@example.com', password = 'secret123', confirm = 'secret123' } = {}) {
  if (name) await userEvent.type(screen.getByLabelText(/full name/i), name)
  if (email) await userEvent.type(screen.getByLabelText(/^email/i), email)
  if (password) await userEvent.type(screen.getByLabelText(/^password/i), password)
  if (confirm) await userEvent.type(screen.getByLabelText(/confirm password/i), confirm)
  await userEvent.click(screen.getByRole('button', { name: 'Create account' }))
}

describe('RegisterPage', () => {
  it('validates fields before calling the API', async () => {
    const register = vi.fn()
    renderPage(register)
    await fill({ name: '', email: 'bad', password: 'short', confirm: 'other' })

    expect(screen.getByLabelText(/full name/i)).toHaveAccessibleDescription('Name is required')
    expect(screen.getByLabelText(/^email/i)).toHaveAccessibleDescription('Enter a valid email address')
    expect(screen.getByLabelText(/^password/i)).toHaveAccessibleDescription('Use at least 8 characters')
    expect(screen.getByLabelText(/confirm password/i)).toHaveAccessibleDescription('Passwords do not match')
    expect(register).not.toHaveBeenCalled()
  })

  it('requires a letter and a number in the password', async () => {
    renderPage(vi.fn())
    await fill({ password: 'onlyletters', confirm: 'onlyletters' })
    expect(screen.getByLabelText(/^password/i)).toHaveAccessibleDescription('Use at least one letter and one number')
  })

  it('registers and navigates to the dashboard', async () => {
    const register = vi.fn().mockResolvedValue({})
    renderPage(register)
    await fill()
    expect(register).toHaveBeenCalledWith({ fullName: 'Alice Smith', email: 'alice@example.com', password: 'secret123', confirmPassword: 'secret123' })
    expect(await screen.findByText('Dashboard page')).toBeInTheDocument()
  })

  it('shows API field errors next to the right input', async () => {
    const register = vi.fn().mockRejectedValue({
      response: { status: 409, data: { error: { code: 'conflict', message: 'An account with this email already exists' } } },
    })
    renderPage(register)
    await fill()
    expect(await screen.findByRole('alert')).toHaveTextContent('An account with this email already exists')
  })
})
