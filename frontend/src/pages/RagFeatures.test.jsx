import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { vi } from 'vitest'
import SmartSearchPage from './SmartSearchPage'
import CareerAssistantPage from './CareerAssistantPage'
import FormattedText from '../components/ai/FormattedText'
import { TestProviders } from '../test/testUtils'
import * as aiService from '../services/aiService'
import * as searchService from '../services/searchService'

vi.mock('../services/aiService')
vi.mock('../services/searchService')

const CITATION = { label: 'S1', source_type: 'application', source_id: 'a1', source_title: 'Job: Frontend Developer at Northwind', section: null, snippet: 'React developer…', score: 0.62 }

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
  searchService.getIndexStatus.mockResolvedValue({ configured: true, embedding_model: 'm', searchable_sources: 1, indexed_sources: 1, stale_sources: 0, total_chunks: 2 })
})

describe('citation markers', () => {
  it('renders [S1] and [S1, S2] as source badges', () => {
    render(<FormattedText text="Fits well [S1]. Also [S1, S2]." />)
    expect(screen.getAllByLabelText('source S1')).toHaveLength(2)
    expect(screen.getByLabelText('source S2')).toBeInTheDocument()
    expect(screen.queryByText('[S1]')).not.toBeInTheDocument()
  })
})

describe('Ask my documents', () => {
  it('shows a grounded answer with cited sources linking to the application', async () => {
    aiService.askDocuments.mockResolvedValue({ answer: 'The Northwind role fits best [S1].', grounded: true, citations: [CITATION], sources: [CITATION] })
    renderWith(<SmartSearchPage />)
    await userEvent.click(screen.getByRole('tab', { name: 'Ask my documents' }))
    await userEvent.type(screen.getByLabelText('Question'), 'Which job fits me best?{Enter}')

    expect(aiService.askDocuments).toHaveBeenCalledWith({ question: 'Which job fits me best?', sourceTypes: undefined })
    expect(await screen.findByText('Grounded in your documents')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /S1.*Frontend Developer/ })).toHaveAttribute('href', '/applications/a1')
  })

  it('is honest when the documents do not contain the answer', async () => {
    aiService.askDocuments.mockResolvedValue({ answer: "I couldn't find this in your documents.", grounded: false, citations: [], sources: [] })
    renderWith(<SmartSearchPage />)
    await userEvent.click(screen.getByRole('tab', { name: 'Ask my documents' }))
    await userEvent.type(screen.getByLabelText('Question'), 'What was my salary?{Enter}')
    expect(await screen.findByText('Not found in your documents')).toBeInTheDocument()
  })
})

describe('Career Assistant with documents', () => {
  it('sends the documents flag and shows citation chips under the reply', async () => {
    aiService.sendChatMessage.mockResolvedValue({
      session: { id: 's1', title: 'Fit' },
      user_message: { id: 'm1', role: 'user', content: 'Which job fits?' },
      assistant_message: { id: 'm2', role: 'assistant', content: 'Northwind fits [S1].', citations: [CITATION] },
    })
    renderWith(<CareerAssistantPage />)
    await userEvent.type(screen.getByLabelText('Message'), 'Which job fits?{Enter}')

    expect(aiService.sendChatMessage).toHaveBeenCalledWith(expect.objectContaining({ useDocuments: true }))
    const sources = await screen.findByText('Sources')
    expect(within(sources.parentElement).getByRole('link', { name: /Frontend Developer/ })).toHaveAttribute('href', '/applications/a1')
  })

  it('can turn document answers off', async () => {
    aiService.sendChatMessage.mockResolvedValue({ session: { id: 's1', title: 't' }, user_message: { id: 'm1', role: 'user', content: 'hi' }, assistant_message: { id: 'm2', role: 'assistant', content: 'Hello', citations: null } })
    renderWith(<CareerAssistantPage />)
    await userEvent.click(screen.getByLabelText(/answer from my resumes/i))
    await userEvent.type(screen.getByLabelText('Message'), 'hi{Enter}')
    expect(aiService.sendChatMessage).toHaveBeenCalledWith(expect.objectContaining({ useDocuments: false }))
  })
})
