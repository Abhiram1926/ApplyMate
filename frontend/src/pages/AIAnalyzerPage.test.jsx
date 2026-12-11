import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { vi } from 'vitest'
import AIAnalyzerPage from './AIAnalyzerPage'
import { TestProviders } from '../test/testUtils'
import * as aiService from '../services/aiService'
import * as resumesService from '../services/resumesService'
import * as applicationsService from '../services/applicationsService'

vi.mock('../services/aiService')
vi.mock('../services/resumesService')
vi.mock('../services/applicationsService')

const JD = 'We need a React developer with TypeScript, REST APIs, testing experience and Docker familiarity.'

const ANALYSIS = {
  id: 'an1',
  analysis_type: 'resume_analysis',
  title: 'Frontend Dev @ Acme',
  resume_id: 'r1',
  application_id: null,
  job_description: 'We need React, TypeScript and testing skills for a frontend developer role in Bengaluru.',
  match_score: 56,
  created_at: '2026-12-01T10:00:00Z',
  cached: false,
  result: {
    summary: 'Good frontend fit.',
    resume_title: 'Main resume',
    matching_skills: ['React'],
    missing_skills: ['TypeScript'],
    relevant_experience: ['Internship'],
    keywords: [
      { keyword: 'React', importance: 'high', found_in_resume: true, evidence: 'React components' },
      { keyword: 'TypeScript', importance: 'high', found_in_resume: false, evidence: '' },
    ],
    project_relevance: [],
    improvement_suggestions: ['Quantify impact'],
    recommended_topics: ['TypeScript basics'],
    score_breakdown: {
      score: 56, matched_weight: 5, total_weight: 9, method: 'Weighted share of keywords (high=3, medium=2, low=1).',
      by_importance: { high: { found: 1, total: 2 }, medium: { found: 1, total: 1 }, low: { found: 0, total: 1 } },
    },
    disclaimer: 'This is an estimated heuristic match score… not an ATS score.',
  },
}

function renderPage(path = '/ai/analyzer') {
  return render(
    <TestProviders>
      <MemoryRouter initialEntries={[path]}>
        <AIAnalyzerPage />
      </MemoryRouter>
    </TestProviders>,
  )
}

describe('AIAnalyzerPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    aiService.getAIStatus.mockResolvedValue({ configured: true, model: 'gemini' })
    aiService.listAnalyses.mockResolvedValue({ items: [], total: 0 })
    resumesService.listResumes.mockResolvedValue([{ id: 'r1', title: 'Main resume', is_default: true }])
    applicationsService.listApplications.mockResolvedValue({ items: [{ id: 'a1', job_title: 'Frontend Dev', company: { name: 'Acme' }, job_description: JD }], total: 1 })
  })

  it('requires a job description before calling the AI', async () => {
    renderPage()
    await screen.findByText('Main resume (default)')
    await userEvent.click(screen.getByRole('button', { name: 'Analyze' }))
    expect(screen.getByRole('alert')).toHaveTextContent(/paste a job description/i)
    expect(aiService.runAnalysis).not.toHaveBeenCalled()
  })

  it('runs an analysis and explains the score', async () => {
    aiService.runAnalysis.mockResolvedValue(ANALYSIS)
    renderPage()
    await screen.findByText('Main resume (default)')
    await userEvent.type(screen.getByLabelText(/job description/i), JD)
    await userEvent.click(screen.getByRole('button', { name: 'Analyze' }))

    expect(aiService.runAnalysis).toHaveBeenCalledWith('resume_analysis', expect.objectContaining({ resumeId: 'r1', jobDescription: JD }))
    expect(await screen.findByRole('img', { name: /keyword \/ skill coverage: 56 out of 100/i })).toBeInTheDocument()
    expect(screen.getByText(/how it's calculated/i)).toBeInTheDocument()
    expect(screen.getByText(/5 of 9 weighted points/i)).toBeInTheDocument()
    expect(screen.getByText(/not an ATS score/i)).toBeInTheDocument()
    const table = screen.getByRole('table', { name: /keywords/i })
    expect(within(table).getByText('TypeScript')).toBeInTheDocument()
  }, 15000)

  it("uses the application's saved description, and an old job-match link opens Analysis", async () => {
    aiService.runAnalysis.mockResolvedValue(ANALYSIS)
    renderPage('/ai/analyzer?application=a1&mode=job_match')
    expect(await screen.findByRole('tab', { name: 'Analysis' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.queryByRole('tab', { name: 'Job match' })).not.toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Optimize' })).toBeInTheDocument()
    await screen.findByText(/leave empty to use the application's saved description/i)
    await userEvent.click(screen.getByRole('button', { name: 'Analyze' }))
    await waitFor(() => expect(aiService.runAnalysis).toHaveBeenCalledWith('resume_analysis', expect.objectContaining({ applicationId: 'a1', jobDescription: '' })))
  })

  it('offers Optimize as the next step, for exactly the analysed resume and job', async () => {
    aiService.runAnalysis.mockResolvedValueOnce(ANALYSIS).mockResolvedValueOnce({
      ...ANALYSIS, id: 'op1', analysis_type: 'resume_optimization', match_score: null,
      result: { summary: 'Frontend developer focused on React.', bullets: [], skills_to_highlight: ['React'], missing_skills: ['TypeScript'], tips: [], resume_title: 'Main resume', disclaimer: 'd' },
    })
    renderPage()
    await screen.findByText('Main resume (default)')
    await userEvent.type(screen.getByLabelText(/job description/i), JD)
    await userEvent.click(screen.getByRole('button', { name: 'Analyze' }))

    await userEvent.click(await screen.findByRole('button', { name: 'Optimize my resume' }))
    await waitFor(() => expect(aiService.runAnalysis).toHaveBeenLastCalledWith('resume_optimization', {
      resumeId: 'r1', applicationId: null, jobDescription: ANALYSIS.job_description,
    }))
    expect(screen.getByRole('tab', { name: 'Optimize' })).toHaveAttribute('aria-selected', 'true')
  }, 15000)

  it('shows API errors such as rate limits', async () => {
    aiService.runAnalysis.mockRejectedValue({ response: { status: 429, data: { error: { code: 'ai_rate_limited', message: 'The AI service is busy. Please wait a minute.' } } } })
    renderPage()
    await screen.findByText('Main resume (default)')
    await userEvent.type(screen.getByLabelText(/job description/i), JD)
    await userEvent.click(screen.getByRole('button', { name: 'Analyze' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('busy')
  })

  it('warns when AI is not configured', async () => {
    aiService.getAIStatus.mockResolvedValue({ configured: false, model: 'gemini' })
    renderPage()
    expect(await screen.findByText(/AI features aren't available right now/i)).toBeInTheDocument()
  })

  it('turns the analysis into an interview prep set in one click', async () => {
    aiService.runAnalysis.mockResolvedValue(ANALYSIS)
    aiService.createInterviewPrep.mockResolvedValue({ id: 'prep1' })
    render(
      <TestProviders>
        <MemoryRouter initialEntries={['/ai/analyzer']}>
          <Routes>
            <Route path="/ai/analyzer" element={<AIAnalyzerPage />} />
            <Route path="/ai/interview-prep" element={<p>Prep page</p>} />
          </Routes>
        </MemoryRouter>
      </TestProviders>,
    )
    await userEvent.type(screen.getByLabelText(/^job description/i), JD)
    await userEvent.click(screen.getByRole('button', { name: 'Analyze' }))
    expect(await screen.findByRole('heading', { name: /prepare for this interview: 51 questions/i })).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: /generate interview prep/i }))
    expect(aiService.createInterviewPrep).toHaveBeenCalledWith({ analysisId: 'an1', perLevel: 17 })
    expect(await screen.findByText('Prep page')).toBeInTheDocument()
  })
})
