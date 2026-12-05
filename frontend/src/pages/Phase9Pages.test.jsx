import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { vi } from 'vitest'
import InterviewPrepPage from './InterviewPrepPage'
import CareerAssistantPage from './CareerAssistantPage'
import FormattedText, { toBlocks } from '../components/ai/FormattedText'
import { TestProviders } from '../test/testUtils'
import * as aiService from '../services/aiService'
import * as applicationsService from '../services/applicationsService'

vi.mock('../services/aiService')
vi.mock('../services/applicationsService')

function renderWithProviders(ui) {
  return render(
    <TestProviders auth={{ user: { id: 'u1', full_name: 'Alice', email: 'a@x.com', target_role: 'Frontend Developer' } }}>
      <MemoryRouter>{ui}</MemoryRouter>
    </TestProviders>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  aiService.getAIStatus.mockResolvedValue({ configured: true })
  aiService.listAnalyses.mockResolvedValue({ items: [], total: 0 })
  aiService.listChatSessions.mockResolvedValue([])
  applicationsService.listApplications.mockResolvedValue({ items: [], total: 0 })
})

describe('FormattedText', () => {
  it('turns markdown-ish text into blocks', () => {
    expect(toBlocks('Intro\n\n- one\n- two\n\n1. first').map((b) => b.type)).toEqual(['p', 'ul', 'ol'])
  })

  it('renders bold text and never executes HTML', () => {
    const { container } = render(<FormattedText text={'**Tip:** use <script>alert(1)</script>'} />)
    expect(screen.getByText('Tip:').tagName).toBe('STRONG')
    expect(container.querySelector('script')).toBeNull()
    expect(container.textContent).toContain('<script>alert(1)</script>')
  })
})

describe('InterviewPrepPage', () => {
  const SOURCE = { id: 'a1', analysis_type: 'resume_analysis', title: 'Frontend Developer @ Acme', match_score: 64, created_at: '2026-12-01T10:00:00Z' }
  const q = (id, level, extra = {}) => ({
    id, level, question: `Sample question ${id}?`, topic: 'React', question_type: 'technical', jd_reference: 'build UIs with React',
    suggested_answer: `Model answer ${id}`, key_points: ['Point'], in_resume: true, ...extra,
  })
  const PREP = {
    id: 'p1',
    analysis_type: 'interview_questions',
    title: 'Interview prep · Frontend Developer @ Acme',
    created_at: '2026-12-02T10:00:00Z',
    result: {
      kind: 'interview_prep', role: 'Frontend Developer', experience_level: 'junior', category: 'job_description',
      source_analysis_id: 'a1', source_title: 'Frontend Developer @ Acme', strengths: ['React', 'JavaScript'],
      truthfulness: { corrections: [], removed: [], rule: 'rule' },
      progress: { practiced: ['b1'], bookmarked: [] },
      questions: [
        q('b1', 'beginner'),
        q('b2', 'beginner', { question: 'What is a Docker image?', topic: 'Docker', in_resume: false, question_type: 'scenario' }),
        q('i1', 'intermediate'),
        q('a1', 'advanced', { question: 'Design a component library?' }),
      ],
    },
  }

  function mockLists({ sets = [], sources = [] } = {}) {
    aiService.listAnalyses.mockImplementation(({ types }) =>
      Promise.resolve(types.includes('interview_questions') ? { items: sets, total: sets.length } : { items: sources, total: sources.length }))
  }

  it('sends people to the analyzer when they have no analyses yet', async () => {
    mockLists()
    renderWithProviders(<InterviewPrepPage />)
    expect(await screen.findByRole('link', { name: /analyze my resume/i })).toHaveAttribute('href', '/ai/analyzer')
    expect(screen.queryByLabelText(/job role/i)).not.toBeInTheDocument() // no role form any more
  })

  it('builds a 51-question set from a saved analysis', async () => {
    mockLists({ sources: [SOURCE] })
    aiService.createInterviewPrep.mockResolvedValue({ ...PREP, cached: false })
    aiService.getAnalysis.mockResolvedValue(PREP)
    renderWithProviders(<InterviewPrepPage />)

    const picker = await screen.findByLabelText(/build from this analysis/i)
    await waitFor(() => expect(picker).toHaveAttribute('data-value', 'a1'))
    await userEvent.click(screen.getByRole('button', { name: /generate 51 questions/i }))
    expect(aiService.createInterviewPrep).toHaveBeenCalledWith({ analysisId: 'a1', perLevel: 17, force: false })
    expect(await screen.findByRole('heading', { name: 'Frontend Developer' })).toBeInTheDocument()
    expect(aiService.getAnalysis).toHaveBeenCalledWith('p1')
  })

  it('shows the set by level, with gaps, filters and progress', async () => {
    mockLists({ sets: [{ id: 'p1', title: PREP.title, created_at: PREP.created_at }], sources: [SOURCE] })
    aiService.getAnalysis.mockResolvedValue(PREP)
    aiService.saveInterviewProgress.mockResolvedValue({})
    renderWithProviders(<InterviewPrepPage />)

    expect(await screen.findByRole('heading', { name: /beginner/i })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /intermediate/i })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /advanced/i })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Readiness 25%' })).toBeInTheDocument() // 1 of 4 practiced
    expect(screen.getByText(/not on your resume: study this/i)).toBeInTheDocument()
    expect(screen.getByText('Scenario')).toBeInTheDocument()

    // Level tab filters the list.
    await userEvent.click(screen.getByRole('tab', { name: /advanced/i }))
    expect(screen.getByText('Design a component library?')).toBeInTheDocument()
    expect(screen.queryByText('What is a Docker image?')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('tab', { name: /all/i }))

    // Skill-gap filter.
    await userEvent.click(screen.getByRole('button', { name: 'Skill gaps' }))
    expect(screen.getByText('Showing 1 of 4')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }))

    // Suggested answer + marking practiced (saved to the server).
    const card = screen.getByRole('article', { name: 'Design a component library?' })
    await userEvent.click(within(card).getByRole('button', { name: /show suggested answer/i }))
    expect(within(card).getByText('Model answer a1')).toBeInTheDocument()
    await userEvent.click(within(card).getByRole('button', { name: 'Mark as practiced' }))
    await waitFor(() => expect(aiService.saveInterviewProgress).toHaveBeenCalledWith('p1', { practiced: ['b1', 'a1'], bookmarked: [] }), { timeout: 2000 })
    expect(screen.getByRole('img', { name: 'Readiness 50%' })).toBeInTheDocument()
  }, 20000)

  it('evaluates a practice answer', async () => {
    mockLists({ sets: [{ id: 'p1', title: PREP.title, created_at: PREP.created_at }] })
    aiService.getAnalysis.mockResolvedValue(PREP)
    aiService.saveInterviewProgress.mockResolvedValue({})
    aiService.evaluateAnswer.mockResolvedValue({ result: { score: 7, verdict: 'Good start.', strengths: ['Clear'], improvements: ['Mention diffing'], improved_answer: 'Better.' } })
    renderWithProviders(<InterviewPrepPage />)

    const card = await screen.findByRole('article', { name: 'Design a component library?' })
    await userEvent.click(within(card).getByRole('button', { name: /practice my answer/i }))
    await userEvent.type(within(card).getByLabelText('Your answer'), 'I would start with design tokens and accessible primitives.')
    await userEvent.click(within(card).getByRole('button', { name: 'Get feedback' }))
    expect(await within(card).findByText('7/10')).toBeInTheDocument()
    expect(aiService.evaluateAnswer).toHaveBeenCalledWith(expect.objectContaining({ role: 'Frontend Developer', category: 'job_description' }))
  })

  it('still opens older quick-practice sets', async () => {
    mockLists({ sets: [{ id: 'old', title: 'React · Frontend Developer (junior)', created_at: PREP.created_at }] })
    aiService.getAnalysis.mockResolvedValue({
      id: 'old', title: 'React · Frontend Developer (junior)', created_at: PREP.created_at,
      result: { role: 'Frontend Developer', category: 'react', questions: [{ question: 'What is the virtual DOM?', difficulty: 'easy', suggested_answer: 'A copy.', key_points: [] }] },
    })
    renderWithProviders(<InterviewPrepPage />)
    expect(await screen.findByText('What is the virtual DOM?')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Mark as practiced' })).not.toBeInTheDocument()
  })
})

describe('CareerAssistantPage', () => {
  it('sends a message and shows the reply', async () => {
    aiService.sendChatMessage.mockResolvedValue({
      session: { id: 's1', title: 'Hi' },
      user_message: { id: 'm1', role: 'user', content: 'Hi there' },
      assistant_message: { id: 'm2', role: 'assistant', content: 'Hello! **How** can I help?' },
    })
    renderWithProviders(<CareerAssistantPage />)
    await userEvent.type(screen.getByLabelText('Message'), 'Hi there{Enter}')

    expect(aiService.sendChatMessage).toHaveBeenCalledWith({ sessionId: null, message: 'Hi there', includeContext: true, useDocuments: true, useTools: true })
    expect(await screen.findByText('How')).toBeInTheDocument()
    expect(screen.getByLabelText('Message')).toHaveValue('')
  })

  it('keeps the typed text when sending fails', async () => {
    aiService.sendChatMessage.mockRejectedValue({ response: { data: { error: { message: 'The AI service is temporarily unavailable.' } } } })
    renderWithProviders(<CareerAssistantPage />)
    await userEvent.type(screen.getByLabelText('Message'), 'Important question{Enter}')
    expect(await screen.findByRole('alert')).toHaveTextContent('temporarily unavailable')
    expect(screen.getByLabelText('Message')).toHaveValue('Important question')
  })

  it('opens a previous conversation', async () => {
    aiService.listChatSessions.mockResolvedValue([{ id: 's1', title: 'Resume tips' }])
    aiService.getChatSession.mockResolvedValue({ id: 's1', messages: [{ id: 'm1', role: 'user', content: 'Old question' }, { id: 'm2', role: 'assistant', content: 'Old answer' }] })
    renderWithProviders(<CareerAssistantPage />)
    const nav = await screen.findByRole('navigation', { name: 'Conversations' })
    await userEvent.click(await within(nav).findByRole('button', { name: 'Resume tips' }))
    await waitFor(() => expect(screen.getByText('Old answer')).toBeInTheDocument())
  })
})
