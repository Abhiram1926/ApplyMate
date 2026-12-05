import { chooseOption } from '../../test/testUtils'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import AIUsageCard, { featureName } from './AIUsageCard'
import * as aiService from '../../services/aiService'

vi.mock('../../services/aiService')

const USAGE = {
  days: 30,
  daily_token_limit: 300000,
  tokens_today: 250000,
  totals: { calls: 12, errors: 1, error_rate: 0.0833, total_tokens: 41230, avg_latency_ms: 1840, p95_latency_ms: 4200 },
  by_endpoint: [
    { name: 'POST /ai/chat', calls: 8, errors: 1, total_tokens: 30000, avg_latency_ms: 2100 },
    { name: 'POST /applications', calls: 4, errors: 0, total_tokens: 0, avg_latency_ms: 300 },
  ],
  by_operation: [],
  daily: [],
  recent_errors: [{ created_at: '2026-12-02T10:00:00Z', endpoint: 'POST /ai/chat', operation: 'generate_text', error_code: 'AIUnavailableError' }],
}

beforeEach(() => vi.clearAllMocks())

describe('AIUsageCard', () => {
  it('shows totals, the budget meter, per-feature rows and recent errors', async () => {
    aiService.getAIUsage.mockResolvedValue(USAGE)
    render(<AIUsageCard />)

    expect(await screen.findByText('41,230')).toBeInTheDocument()
    expect(screen.getByText('8%')).toBeInTheDocument() // error rate
    expect(screen.getByText('4.2 s')).toBeInTheDocument() // p95
    const meter = screen.getByRole('meter', { name: "Today's AI budget" })
    expect(meter).toHaveAttribute('aria-valuenow', '250000')
    expect(screen.getByText(/nearly used up/)).toBeInTheDocument() // 83% >= 80%

    const table = screen.getByRole('table', { name: 'AI usage by feature' })
    expect(within(table).getByRole('rowheader', { name: 'Career Assistant' })).toBeInTheDocument()
    expect(within(table).getByRole('rowheader', { name: 'Indexing (new application)' })).toBeInTheDocument()
    expect(screen.getByText('AIUnavailableError')).toBeInTheDocument()
  })

  it('changes the period', async () => {
    aiService.getAIUsage.mockResolvedValue({ ...USAGE, by_endpoint: [], recent_errors: [] })
    render(<AIUsageCard />)
    await screen.findByText('No AI calls in this period yet.')
    await chooseOption(userEvent, screen.getByLabelText('Period'), '7')
    expect(aiService.getAIUsage).toHaveBeenLastCalledWith({ days: 7 })
  })

  it('falls back to the raw endpoint for unknown features', () => {
    expect(featureName('GET /something/new')).toBe('GET /something/new')
  })
})
