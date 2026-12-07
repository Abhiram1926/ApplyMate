import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import WritingDraftsCard from './WritingDrafts'
import * as aiService from '../../services/aiService'
import * as companiesService from '../../services/companiesService'

vi.mock('../../services/aiService')
vi.mock('../../services/companiesService')

const APPLICATION = { id: 'a1', job_title: 'Frontend Developer', company: { id: 'c1', name: 'Acme Cloud' } }

beforeEach(() => {
  vi.clearAllMocks()
  companiesService.getCompany.mockResolvedValue({ id: 'c1', name: 'Acme Cloud', recruiter_name: 'Priya Sharma', recruiter_email: 'priya@acme.example' })
})

describe('Write with AI', () => {
  it('writes a thank-you email, lets you edit it and opens it in the email app', async () => {
    const user = userEvent.setup()
    aiService.writeDraft.mockResolvedValue({
      kind: 'thank_you_email', subject: 'Thank you for the interview', resume_title: 'Main resume', total_tokens: 900,
      body: 'Hi Priya,\n\nThank you for Monday.\n\nBest,\nAlex',
      removed: [],
    })
    render(<WritingDraftsCard application={APPLICATION} />)

    await user.click(screen.getByRole('button', { name: /thank-you email/i }))
    const dialog = screen.getByRole('dialog')
    expect(await within(dialog).findByDisplayValue('Priya Sharma')).toBeInTheDocument() // recruiter from the Company page
    await user.click(within(dialog).getByRole('button', { name: 'Friendly' }))
    await user.type(within(dialog).getByLabelText(/what did you talk about/i), 'API design')
    await user.click(within(dialog).getByRole('button', { name: /write thank-you email/i }))

    expect(aiService.writeDraft).toHaveBeenCalledWith({ applicationId: 'a1', kind: 'thank_you_email', tone: 'friendly', recipientName: 'Priya Sharma', notes: 'API design' })
    expect(await within(dialog).findByDisplayValue('Thank you for the interview')).toBeInTheDocument()
    const body = within(dialog).getByLabelText(/^Email/)
    await user.clear(body)
    await user.type(body, 'Edited text')
    const mail = within(dialog).getByRole('link', { name: /open in email app/i })
    expect(mail.getAttribute('href')).toBe(`mailto:${encodeURIComponent('priya@acme.example')}?subject=${encodeURIComponent('Thank you for the interview')}&body=${encodeURIComponent('Edited text')}`)
    expect(within(dialog).getByText(/nothing had to be removed/i)).toBeInTheDocument()
  })

  it('shows what the honesty check removed from a cover letter', async () => {
    const user = userEvent.setup()
    aiService.writeDraft.mockResolvedValue({
      kind: 'cover_letter', subject: '', resume_title: 'Main resume', total_tokens: 1200,
      body: 'Dear Hiring Manager,\n\nI built a job tracker with React.',
      removed: [{ item: 'I have 5 years of Docker experience.', reason: "It claims Docker, which isn't on your resume." }],
    })
    render(<WritingDraftsCard application={APPLICATION} />)
    await user.click(screen.getByRole('button', { name: /cover letter/i }))
    const dialog = screen.getByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: /write cover letter/i }))

    expect(await within(dialog).findByText(/honesty check removed 1 sentence/i)).toBeInTheDocument()
    expect(within(dialog).getByText('I have 5 years of Docker experience.')).toBeInTheDocument()
    expect(within(dialog).queryByLabelText('Subject')).not.toBeInTheDocument() // letters have no subject
    expect(within(dialog).queryByRole('link', { name: /open in email app/i })).not.toBeInTheDocument()
  })

  it('shows an error and keeps the form when writing fails', async () => {
    const user = userEvent.setup()
    aiService.writeDraft.mockRejectedValue({ response: { status: 400, data: { error: { code: 'ai_input', message: 'Upload a resume first.' } } } })
    render(<WritingDraftsCard application={APPLICATION} />)
    await user.click(screen.getByRole('button', { name: /follow-up email/i }))
    const dialog = screen.getByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: /write follow-up email/i }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Upload a resume first.')
    expect(within(dialog).getByRole('button', { name: /write follow-up email/i })).toBeInTheDocument()
  })
})
