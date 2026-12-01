import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import App from './App'
import { getSystemHealth } from './services/healthService'

vi.mock('./services/healthService', () => ({ getSystemHealth: vi.fn() }))

// App uses BrowserRouter, which reads the real (jsdom) URL, so we set it with history.pushState.
function renderAppAt(path) {
  window.history.pushState({}, '', path)
  return render(<App />)
}

describe('App routing', () => {
  beforeEach(() => {
    getSystemHealth.mockResolvedValue({ reachable: true, api: 'ok', database: 'ok' })
  })

  it('redirects / to the dashboard', async () => {
    renderAppAt('/')
    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/dashboard')
  })

  it('dashboard shows an honest empty state and live system status', async () => {
    renderAppAt('/dashboard')
    expect(screen.getByText('No applications tracked yet')).toBeInTheDocument()
    expect(await screen.findByText('All systems connected')).toBeInTheDocument()
  })

  it('shows a not-found page for unknown URLs', async () => {
    renderAppAt('/does-not-exist')
    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('link', { name: 'Go to dashboard' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument()
  })

  it('UI kit form shows validation errors when submitted empty', async () => {
    renderAppAt('/ui-kit')
    await userEvent.click(screen.getByRole('button', { name: 'Validate form' }))
    expect(screen.getByLabelText(/full name/i)).toHaveAccessibleDescription('Name is required')
    expect(screen.getByLabelText(/^email/i)).toHaveAccessibleDescription('Email is required')
    expect(screen.getByLabelText(/^status/i)).toHaveAccessibleDescription('Choose a status')
  })
})
