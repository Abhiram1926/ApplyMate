import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import MockInterview, { pickQuestions } from './MockInterview'
import * as aiService from '../../services/aiService'

vi.mock('../../services/aiService')

const QUESTIONS = [
  { id: 'b1', level: 'beginner', topic: 'React', question: 'What is a React component?' },
  { id: 'b2', level: 'beginner', topic: 'SQL', question: 'What is a primary key?' },
  { id: 'i1', level: 'intermediate', topic: 'FastAPI', question: 'How do you validate a request body in FastAPI?' },
  { id: 'a1', level: 'advanced', topic: 'Design', question: 'How would you design a rate limiter?' },
]
const META = { role: 'Full Stack Developer', experience_level: 'junior', category: 'job_description' }
const FEEDBACK = (score) => ({ result: { score, verdict: 'Clear and correct.', strengths: ['Good definition'], improvements: ['Add an example'], improved_answer: 'A component is a reusable piece of UI…' } })

function renderMock(props = {}) {
  const onPracticed = vi.fn()
  const onClose = vi.fn()
  render(<MockInterview open questions={QUESTIONS} meta={META} practiced={new Set()} onPracticed={onPracticed} onClose={onClose} {...props} />)
  return { onPracticed, onClose }
}

beforeEach(() => vi.clearAllMocks())

describe('pickQuestions', () => {
  it('puts unpractised questions first and orders them from easy to hard', () => {
    const picked = pickQuestions(QUESTIONS, { count: 3, level: 'all', practiced: new Set(['b1']) })
    expect(picked).toHaveLength(3)
    expect(picked.map((q) => q.id)).not.toContain('b1')
    const order = { beginner: 0, intermediate: 1, advanced: 2 }
    expect(picked.map((q) => order[q.level])).toEqual([...picked.map((q) => order[q.level])].sort())
  })

  it('filters by level', () => {
    expect(pickQuestions(QUESTIONS, { count: 5, level: 'beginner', practiced: new Set() }).every((q) => q.level === 'beginner')).toBe(true)
  })
})

describe('MockInterview', () => {
  it('runs a round: answer, feedback, skip, summary, and marks answered questions as practised', async () => {
    const user = userEvent.setup()
    aiService.evaluateAnswer.mockResolvedValue(FEEDBACK(8))
    const { onPracticed } = renderMock()

    expect(screen.getByRole('heading', { name: /ready for a practice round/i })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^Beginner/ }))
    await user.click(screen.getByRole('button', { name: /start mock interview/i }))

    // Question 1
    expect(screen.getByText('1 / 2')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Your answer'), 'It is a reusable function that returns UI.')
    await user.click(screen.getByRole('button', { name: 'Submit answer' }))

    expect(await screen.findByText(/Buddy's feedback · 8\/10/)).toBeInTheDocument()
    expect(screen.getByText('Add an example')).toBeInTheDocument()
    expect(aiService.evaluateAnswer).toHaveBeenCalledWith(expect.objectContaining({ role: 'Full Stack Developer', answer: 'It is a reusable function that returns UI.' }))
    expect(onPracticed).toHaveBeenCalledTimes(1)

    // Question 2: skip it
    await user.click(screen.getByRole('button', { name: /next question/i }))
    expect(screen.getByText('2 / 2')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /skip question/i }))

    // Summary
    expect(screen.getByRole('heading', { name: '8/10' })).toBeInTheDocument()
    expect(screen.getByText(/1 answered · 1 skipped/)).toBeInTheDocument()
    expect(within(screen.getByRole('list')).getAllByRole('listitem')).toHaveLength(2)
  })

  it('asks for a real answer before calling the AI', async () => {
    const user = userEvent.setup()
    renderMock()
    await user.click(screen.getByRole('button', { name: /start mock interview/i }))
    await user.type(screen.getByLabelText('Your answer'), 'Yes')
    await user.click(screen.getByRole('button', { name: 'Submit answer' }))
    expect(screen.getByRole('alert')).toHaveTextContent(/at least a sentence/i)
    expect(aiService.evaluateAnswer).not.toHaveBeenCalled()
  })

  it('shows the AI error and keeps the answer', async () => {
    const user = userEvent.setup()
    aiService.evaluateAnswer.mockRejectedValue({ response: { status: 503, data: { error: { code: 'ai_unavailable', message: 'The AI service is busy.' } } } })
    renderMock()
    await user.click(screen.getByRole('button', { name: /start mock interview/i }))
    await user.type(screen.getByLabelText('Your answer'), 'A long enough answer for the test.')
    await user.click(screen.getByRole('button', { name: 'Submit answer' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('busy')
    expect(screen.getByLabelText('Your answer')).toHaveValue('A long enough answer for the test.')
  })

  it('closes from the setup screen with Escape', async () => {
    const user = userEvent.setup()
    const { onClose } = renderMock()
    await user.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalled()
  })
})
