import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { vi } from 'vitest'
import SmartSearchPage from './SmartSearchPage'
import SimilarApplications from '../components/applications/SimilarApplications'
import { TestProviders } from '../test/testUtils'
import * as searchService from '../services/searchService'

vi.mock('../services/searchService')

const STATUS = { configured: true, embedding_model: 'gemini-embedding-001', searchable_sources: 4, indexed_sources: 3, stale_sources: 1, total_chunks: 8 }

function renderWith(ui) {
  return render(
    <TestProviders>
      <MemoryRouter>{ui}</MemoryRouter>
    </TestProviders>,
  )
}

describe('SmartSearchPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    searchService.getIndexStatus.mockResolvedValue(STATUS)
  })

  it('shows the index status and reindexes on demand', async () => {
    searchService.reindexDocuments.mockResolvedValue({ sources: 4, chunks_embedded: 2 })
    renderWith(<SmartSearchPage />)
    expect(await screen.findByText('3 / 4')).toBeInTheDocument()
    expect(screen.getByText(/1 document\(s\) need indexing/)).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Reindex' }))
    expect(await screen.findByText('Index updated')).toBeInTheDocument()
    expect(searchService.getIndexStatus).toHaveBeenCalledTimes(2)
  })

  it('searches with the chosen filter and links results to their source', async () => {
    searchService.semanticSearch.mockResolvedValue({
      results: [
        { chunk_id: 'c1', source_type: 'application', source_id: 'a1', source_title: 'Job: UI Engineer at Fabrikam', section: null, content: 'Accessible interfaces with React', score: 0.62 },
        { chunk_id: 'c2', source_type: 'resume', source_id: 'r1', source_title: 'Resume: Demo', section: 'Projects', content: 'ApplyMate project', score: 0.55 },
      ],
    })
    renderWith(<SmartSearchPage />)
    await userEvent.click(screen.getByRole('radio', { name: 'Job descriptions' }))
    await userEvent.type(screen.getByLabelText('Search query'), 'accessible user interfaces{Enter}')

    expect(searchService.semanticSearch).toHaveBeenCalledWith({ query: 'accessible user interfaces', sourceTypes: ['application'] })
    const list = await screen.findByRole('list', { name: 'Search results' })
    expect(within(list).getByRole('link', { name: /UI Engineer/ })).toHaveAttribute('href', '/applications/a1')
    expect(within(list).getByRole('link', { name: /Resume: Demo/ })).toHaveAttribute('href', '/resumes')
    expect(within(list).getByText('Projects')).toBeInTheDocument()
  })

  it('shows the API error, e.g. when AI is not configured', async () => {
    searchService.semanticSearch.mockRejectedValue({ response: { data: { error: { message: 'AI features are not configured.' } } } })
    renderWith(<SmartSearchPage />)
    await userEvent.type(screen.getByLabelText('Search query'), 'react{Enter}')
    expect(await screen.findByRole('alert')).toHaveTextContent('not configured')
  })
})

describe('SimilarApplications', () => {
  it('lists similar applications with links', async () => {
    searchService.getSimilarApplications.mockResolvedValue([{ id: 'a2', job_title: 'UI Engineer', company_name: 'Fabrikam', status: 'wishlist', score: 0.81 }])
    renderWith(<SimilarApplications applicationId="a1" />)
    expect(await screen.findByRole('link', { name: 'UI Engineer' })).toHaveAttribute('href', '/applications/a2')
    expect(screen.getByText(/similarity 0.81/)).toBeInTheDocument()
  })

  it('explains what to do when there is nothing to compare', async () => {
    searchService.getSimilarApplications.mockResolvedValue([])
    renderWith(<SimilarApplications applicationId="a1" />)
    await waitFor(() => expect(screen.getByText(/Add a job description/)).toBeInTheDocument())
  })
})
