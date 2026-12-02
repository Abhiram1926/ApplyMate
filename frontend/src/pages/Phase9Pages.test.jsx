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
  const QUESTION_SET = {
    id: 'q1',
    title: 'React · Frontend Developer (junior)',
    result: {
      role: 'Frontend Developer', experience_level: 'junior', category: 'react',
      questions: [{ question: 'What is the virtual DOM?', difficulty: 'easy', suggested_answer: 'A lightweight copy of the DOM.', key_points: ['Diffing'] }],
    },
  }

  it('prefills the role from the profile and generates questions', async () => {
    aiService.generateQuestions.mockResolvedValue(QUESTION_SET)
    renderWithProviders(<InterviewPrepPage />)
    expect(screen.getByLabelText(/job role/i)).toHaveValue('Frontend Developer')

    await userEvent.selectOptions(screen.getByLabelText(/category/i), 'react')
    await userEvent.click(screen.getByRole('button', { name: 'Generate questions' }))
    expect(aiService.generateQuestions).toHaveBeenCalledWith(expect.objectContaining({ role: 'Frontend Developer', category: 'react', experienceLevel: 'junior' }))
    expect(await screen.findByText('What is the virtual DOM?')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: /show suggested answer/i }))
    expect(screen.getByText('A lightweight copy of the DOM.')).toBeInTheDocument()
  })

  it('defaults to job-description questions and requires a job description', async () => {
    renderWithProviders(<InterviewPrepPage />)
    expect(screen.getByLabelText(/category/i)).toHaveValue('job_description')
    await userEvent.click(screen.getByRole('button', { name: 'Generate questions' }))
    expect(screen.getByLabelText(/^job description/i)).toHaveAccessibleDescription(/paste the job description/i)
    expect(aiService.generateQuestions).not.toHaveBeenCalled()
  })

  it('groups job-description questions by level with their JD reference', async () => {
    aiService.generateQuestions.mockResolvedValue({
      id: 'q2',
      title: 'Based on a job description · Frontend Developer (junior)',
      result: {
        role: 'Frontend Developer', experience_level: 'junior', category: 'job_description', based_on_job_description: true,
        truthfulness: { corrections: [], removed: [{ item: 'Off-topic question?', reason: "Its job-description reference isn't in the job description." }], rule: 'rule' },
        questions: [
          { question: 'What is JSX?', level: 'beginner', topic: 'React', jd_reference: 'Build UIs with React', suggested_answer: 'a', key_points: [], in_resume: true },
          { question: 'How would you containerise the app?', level: 'advanced', topic: 'Docker', jd_reference: 'Deploy with Docker', suggested_answer: 'b', key_points: [], in_resume: false },
        ],
      },
    })
    renderWithProviders(<InterviewPrepPage />)
    await userEvent.type(screen.getByLabelText(/^job description/i), 'We need a junior developer to build UIs with React and deploy with Docker containers.')
    await userEvent.click(screen.getByRole('button', { name: 'Generate questions' }))

    expect(aiService.generateQuestions).toHaveBeenCalledWith(expect.objectContaining({ category: 'job_description', jobDescription: expect.stringContaining('React') }))
    expect(await screen.findByRole('heading', { name: /beginner/i })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /advanced/i })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: /intermediate/i })).not.toBeInTheDocument()
    expect(screen.getByText('Deploy with Docker')).toBeInTheDocument()
    expect(screen.getByText(/not on your resume: study this/i)).toBeInTheDocument()
    expect(screen.getByText(/our checks corrected 1 item/i)).toBeInTheDocument()
  })

  it('requires a project description for project-based interviews', async () => {
    renderWithProviders(<InterviewPrepPage />)
    await userEvent.selectOptions(screen.getByLabelText(/category/i), 'project_based')
    await userEvent.click(screen.getByRole('button', { name: 'Generate questions' }))
    expect(screen.getByLabelText(/your project/i)).toHaveAccessibleDescription(/describe your project/i)
    expect(aiService.generateQuestions).not.toHaveBeenCalled()
  })

  it('evaluates a practice answer', async () => {
    aiService.generateQuestions.mockResolvedValue(QUESTION_SET)
    aiService.evaluateAnswer.mockResolvedValue({ result: { score: 7, verdict: 'Good start.', strengths: ['Clear'], improvements: ['Mention diffing'], improved_answer: 'Better.' } })
    renderWithProviders(<InterviewPrepPage />)
    await userEvent.selectOptions(screen.getByLabelText(/category/i), 'react')
    await userEvent.click(screen.getByRole('button', { name: 'Generate questions' }))
    await userEvent.type(await screen.findByLabelText('Your answer'), 'It is an in-memory representation of the UI.')
    await userEvent.click(screen.getByRole('button', { name: 'Get feedback' }))
    expect(await screen.findByText('7/10')).toBeInTheDocument()
    expect(screen.getByText('Mention diffing')).toBeInTheDocument()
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
