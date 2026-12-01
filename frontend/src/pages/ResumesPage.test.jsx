import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { vi } from 'vitest'
import ResumesPage from './ResumesPage'
import { checkFile } from '../components/resume/ResumeUploader'
import { TestProviders } from '../test/testUtils'
import * as resumesService from '../services/resumesService'

vi.mock('../services/resumesService', async (importOriginal) => ({
  ...(await importOriginal()), // keep MAX_RESUME_MB
  listResumes: vi.fn(),
  uploadResume: vi.fn(),
  getResume: vi.fn(),
  setDefaultResume: vi.fn(),
  deleteResume: vi.fn(),
  renameResume: vi.fn(),
  downloadResume: vi.fn(),
}))

const RESUME = {
  id: 'r1',
  title: 'Frontend resume',
  original_filename: 'cv.pdf',
  file_size_bytes: 120000,
  page_count: 2,
  is_default: true,
  created_at: '2026-11-30T10:00:00Z',
  text_length: 3000,
}

function renderPage() {
  return render(
    <TestProviders>
      <MemoryRouter>
        <ResumesPage />
      </MemoryRouter>
    </TestProviders>,
  )
}

const pdf = (name = 'cv.pdf', size = 1000, type = 'application/pdf') => new File([new Uint8Array(size)], name, { type })

describe('checkFile (client-side pre-checks)', () => {
  it('accepts PDFs and rejects other types, empty and huge files', () => {
    expect(checkFile(pdf())).toBeNull()
    expect(checkFile(pdf('photo.png', 10, 'image/png'))).toMatch(/only pdf/i)
    expect(checkFile(pdf('cv.pdf', 0))).toMatch(/empty/i)
    expect(checkFile(pdf('cv.pdf', 6 * 1024 * 1024))).toMatch(/too large/i)
  })
})

describe('ResumesPage', () => {
  beforeEach(() => vi.clearAllMocks())

  it('shows the empty state', async () => {
    resumesService.listResumes.mockResolvedValue([])
    renderPage()
    expect(await screen.findByText('No resumes yet')).toBeInTheDocument()
  })

  it('lists resumes with the default badge and a scanned-PDF warning', async () => {
    resumesService.listResumes.mockResolvedValue([RESUME, { ...RESUME, id: 'r2', title: 'Scanned', is_default: false, text_length: 0 }])
    renderPage()
    expect(await screen.findByText('Frontend resume')).toBeInTheDocument()
    expect(screen.getByText('Default')).toBeInTheDocument()
    expect(screen.getByText(/no text found/i)).toBeInTheDocument()
  })

  it('uploads a chosen file and refreshes the list', async () => {
    resumesService.listResumes.mockResolvedValueOnce([]).mockResolvedValue([RESUME])
    resumesService.uploadResume.mockResolvedValue(RESUME)
    renderPage()
    await screen.findByText('No resumes yet')

    await userEvent.upload(screen.getByLabelText('Resume PDF file'), pdf())
    await userEvent.type(screen.getByLabelText(/title/i), 'Frontend resume')
    await userEvent.click(screen.getByRole('button', { name: 'Upload resume' }))

    await waitFor(() => expect(resumesService.uploadResume).toHaveBeenCalledWith(expect.objectContaining({ title: 'Frontend resume' })))
    expect(await screen.findByText('Resume uploaded')).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Frontend resume' })).toBeInTheDocument()
  })

  it('shows the server error when the upload is rejected', async () => {
    resumesService.listResumes.mockResolvedValue([])
    resumesService.uploadResume.mockRejectedValue({ response: { data: { error: { message: 'Only PDF files are allowed. This file is not a valid PDF.' } } } })
    renderPage()
    await userEvent.upload(await screen.findByLabelText('Resume PDF file'), pdf())
    await userEvent.click(screen.getByRole('button', { name: 'Upload resume' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('not a valid PDF')
  })

  it('deletes a resume after confirmation', async () => {
    resumesService.listResumes.mockResolvedValueOnce([RESUME]).mockResolvedValue([])
    resumesService.deleteResume.mockResolvedValue()
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: 'Delete Frontend resume' }))
    const dialog = screen.getByRole('dialog')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete' }))
    expect(resumesService.deleteResume).toHaveBeenCalledWith('r1')
    expect(await screen.findByText('No resumes yet')).toBeInTheDocument()
  })
})
