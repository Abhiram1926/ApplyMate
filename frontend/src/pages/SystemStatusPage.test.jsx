import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import SystemStatusPage from './SystemStatusPage'
import { getSystemHealth } from '../services/healthService'

// Replace the real service with a fake, so tests never hit the network.
vi.mock('../services/healthService', () => ({ getSystemHealth: vi.fn() }))
// The usage card has its own tests; here it is a placeholder.
vi.mock('../components/ai/AIUsageCard', () => ({ default: () => <p>AI usage card</p> }))

describe('SystemStatusPage', () => {
  it('shows all layers connected when API and database are healthy', async () => {
    getSystemHealth.mockResolvedValue({ reachable: true, api: 'ok', database: 'ok' })

    render(<SystemStatusPage />)

    await waitFor(() => expect(screen.getAllByText('Connected')).toHaveLength(3))
  })

  it('shows the database as unreachable when the backend reports it down', async () => {
    getSystemHealth.mockResolvedValue({ reachable: true, api: 'ok', database: 'unreachable' })

    render(<SystemStatusPage />)

    await waitFor(() => expect(screen.getAllByText('Unreachable')).toHaveLength(1))
    expect(screen.getAllByText('Connected')).toHaveLength(2)
  })

  it('shows optional features: pgvector installed, AI not configured', async () => {
    getSystemHealth.mockResolvedValue({ reachable: true, api: 'ok', database: 'ok', pgvector: '0.8.7', ai: 'not_configured' })
    render(<SystemStatusPage />)
    expect(await screen.findByText('pgvector 0.8.7')).toBeInTheDocument()
    expect(screen.getByText('Not configured')).toBeInTheDocument()
    expect(screen.getByText('AI usage card')).toBeInTheDocument()
  })

  it('re-checks health when "Check again" is clicked', async () => {
    getSystemHealth.mockResolvedValue({ reachable: false, api: 'unreachable', database: 'unknown' })
    render(<SystemStatusPage />)
    await waitFor(() => expect(screen.getAllByText('Unreachable')).toHaveLength(2))

    getSystemHealth.mockResolvedValue({ reachable: true, api: 'ok', database: 'ok' })
    await userEvent.click(screen.getByRole('button', { name: /check again/i }))

    await waitFor(() => expect(screen.getAllByText('Connected')).toHaveLength(3))
  })
})
