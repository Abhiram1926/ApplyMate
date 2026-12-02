import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import ResumeOptimization from './ResumeOptimization'
import AnalysisResult from './AnalysisResult'

const OPTIMIZATION = {
  id: 'o1',
  analysis_type: 'resume_optimization',
  title: 'Frontend Developer @ Northwind',
  created_at: '2026-12-02T10:00:00Z',
  match_score: null,
  result: {
    resume_title: 'My resume',
    summary: 'Frontend developer who builds React apps.',
    bullets: [{ original: 'Built a job tracker with React', improved: 'Built a React job tracker with a reusable component library', reason: 'Matches the UI focus' }],
    skills_to_highlight: ['React', 'JavaScript'],
    missing_skills: ['Docker'],
    tips: ['Put Skills above Education'],
    truthfulness: { corrections: [], removed: [{ item: 'Deployed with Docker on AWS', reason: "It adds Docker, which isn't on your resume." }], rule: 'Only skills shown in your resume are treated as yours.' },
  },
}

describe('ResumeOptimization', () => {
  it('shows before/after bullets, skills to learn and what our checks removed', async () => {
    render(<ResumeOptimization analysis={OPTIMIZATION} />)
    expect(screen.getByText('Built a job tracker with React')).toBeInTheDocument()
    expect(screen.getByText('Built a React job tracker with a reusable component library')).toBeInTheDocument()
    expect(screen.getByText(/learn first, don't add/i)).toBeInTheDocument()
    expect(screen.getByText('Docker')).toBeInTheDocument()

    await userEvent.click(screen.getByText(/our checks corrected 1 item/i))
    expect(screen.getByText('Deployed with Docker on AWS')).toBeInTheDocument()
    expect(screen.getByText(/adds Docker, which isn't on your resume/i)).toBeInTheDocument()
  })
})

describe('AnalysisResult score label', () => {
  it('labels the score as keyword / skill coverage and explains it', () => {
    const analysis = {
      id: 'a1', analysis_type: 'resume_analysis', title: 'Job', created_at: '2026-12-02T10:00:00Z', match_score: 83,
      result: {
        summary: 's', matching_skills: ['React'], missing_skills: ['Docker'], relevant_experience: [], keywords: [], project_relevance: [],
        improvement_suggestions: [], recommended_topics: ['Docker'], disclaimer: 'd', resume_title: 'r',
        score_breakdown: { label: 'Keyword / skill coverage', method: 'Keyword / skill coverage: the weighted share…', matched_weight: 25, total_weight: 30, by_importance: { high: { found: 7, total: 7 }, medium: { found: 2, total: 3 }, low: { found: 0, total: 3 } } },
        truthfulness: { corrections: [], removed: [], rule: 'r' },
      },
    }
    render(<AnalysisResult analysis={analysis} />)
    expect(screen.getByRole('img', { name: /keyword \/ skill coverage: 83 out of 100/i })).toBeInTheDocument()
    expect(screen.getByText(/keyword \/ skill coverage: how it's calculated/i)).toBeInTheDocument()
    expect(screen.getByText(/nothing had to be corrected/i)).toBeInTheDocument()
    expect(screen.getByText(/skills to learn before adding them/i)).toBeInTheDocument()
  })
})
