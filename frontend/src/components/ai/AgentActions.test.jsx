import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { vi } from 'vitest'
import AgentActions, { isProposal } from './AgentActions'
import CareerAssistantPage from '../../pages/CareerAssistantPage'
import { TestProviders } from '../../test/testUtils'
import * as aiService from '../../services/aiService'

vi.mock('../../services/aiService')

const LOOKUP = { id: 'a1', tool_name: 'search_applications', kind: 'read', status: 'completed', summary: 'Searched “Northwind”: 1 found', arguments: {}, error: null, executed_at: '2026-12-02T10:00:00Z' }
const PROPOSAL = {
  id: 'a2', tool_name: 'update_application_status', kind: 'write', status: 'pending',
  summary: 'Move “React Developer” at Northwind from Applied to Interview',
  arguments: { application_id: 'app-1', status: 'interview' }, error: null, executed_at: null,
}

function renderWith(ui) {
  return render(
    <TestProviders>
      <MemoryRouter>{ui}</MemoryRouter>
    </TestProviders>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  aiService.getAIStatus.mockResolvedValue({ configured: true })
  aiService.listChatSessions.mockResolvedValue([])
})

describe('AgentActions', () => {
  it('lists lookups and shows proposals with confirm and cancel', async () => {
    renderWith(<AgentActions actions={[LOOKUP, PROPOSAL]} />)
    await userEvent.click(screen.getByText('Used 1 tool'))
    expect(within(screen.getByRole('list', { name: 'Tool calls' })).getByText('Searched “Northwind”: 1 found')).toBeInTheDocument()

    const card = screen.getByRole('group', { name: /proposed change/i })
    expect(within(card).getByText('Waiting for you')).toBeInTheDocument()
    expect(within(card).getByRole('button', { name: 'Confirm' })).toBeInTheDocument()
    expect(within(card).getByRole('button', { name: 'Cancel' })).toBeInTheDocument()
  })

  it('confirms a proposal and reports the updated action', async () => {
    const done = { ...PROPOSAL, status: 'completed', executed_at: '2026-12-02T10:01:00Z' }
    aiService.confirmAgentAction.mockResolvedValue(done)
    const onChange = vi.fn()
    renderWith(<AgentActions actions={[PROPOSAL]} onChange={onChange} />)

    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }))
    expect(aiService.confirmAgentAction).toHaveBeenCalledWith('a2')
    expect(onChange).toHaveBeenCalledWith(done)
  })

  it('shows completed changes with a link and no buttons', () => {
    renderWith(<AgentActions actions={[{ ...PROPOSAL, status: 'completed', executed_at: 'x' }]} />)
    expect(screen.getByText('Done')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Confirm' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open application' })).toHaveAttribute('href', '/applications/app-1')
  })

  it('treats a proposal the tool rejected as a step, not a card', () => {
    const rejected = { ...PROPOSAL, status: 'failed', error: 'Application not found' }
    expect(isProposal(rejected)).toBe(false)
    expect(isProposal({ ...rejected, executed_at: 'x' })).toBe(true) // confirmed, then failed: keep the card
    renderWith(<AgentActions actions={[rejected]} />)
    expect(screen.queryByRole('group', { name: /proposed change/i })).not.toBeInTheDocument()
    expect(screen.getByText('Used 1 tool')).toBeInTheDocument()
  })
})

describe('Career Assistant agent mode', () => {
  it('sends agent mode by default and updates the card after confirming', async () => {
    aiService.sendChatMessage.mockResolvedValue({
      session: { id: 's1', title: 'Move' },
      user_message: { id: 'm1', role: 'user', content: 'Move Northwind to interview' },
      assistant_message: { id: 'm2', role: 'assistant', content: 'I proposed the change. Please confirm.', actions: [PROPOSAL] },
    })
    aiService.confirmAgentAction.mockResolvedValue({ ...PROPOSAL, status: 'completed', executed_at: 'x' })
    renderWith(<CareerAssistantPage />)

    await userEvent.type(screen.getByLabelText('Message'), 'Move Northwind to interview{Enter}')
    expect(aiService.sendChatMessage).toHaveBeenCalledWith(expect.objectContaining({ useTools: true }))

    await userEvent.click(await screen.findByRole('button', { name: 'Confirm' }))
    expect(await screen.findByText('Done')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Confirm' })).not.toBeInTheDocument()
  }, 15000) // a full chat round trip in jsdom is slow when all test files run in parallel

  it('can turn agent mode off', async () => {
    aiService.sendChatMessage.mockResolvedValue({ session: { id: 's1', title: 't' }, user_message: { id: 'm1', role: 'user', content: 'hi' }, assistant_message: { id: 'm2', role: 'assistant', content: 'Hello' } })
    renderWith(<CareerAssistantPage />)
    await userEvent.click(screen.getByLabelText(/agent mode/i))
    await userEvent.type(screen.getByLabelText('Message'), 'hi{Enter}')
    expect(aiService.sendChatMessage).toHaveBeenCalledWith(expect.objectContaining({ useTools: false }))
  })
})
