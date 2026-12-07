import { beforeEach, describe, expect, it } from 'vitest'
import {
  DRAFT_KEY, emptyResume, filledCount, isSectionFilled, loadDraft, normalizeDraft, parseBullets, parseSkills, pdfFileName, saveDraft, validateResume,
} from './resumeBuilder'

const USER = { full_name: 'Alice Smith', email: 'alice@example.com', target_role: 'AI Engineer' }

describe('resume builder helpers', () => {
  beforeEach(() => window.localStorage.clear())

  it('starts from the account details and counts only real content', () => {
    const resume = emptyResume(USER)
    expect(resume.personal).toMatchObject({ fullName: 'Alice Smith', email: 'alice@example.com', title: 'AI Engineer' })
    // personal info also needs a phone and a city now; blank experience/education rows do not count
    expect(filledCount(resume)).toBe(0)
    resume.personal.phone = '+91 98765 43210'
    resume.personal.location = 'Hyderabad, India'
    expect(filledCount(resume)).toBe(1)

    resume.summary = '  '
    expect(isSectionFilled(resume, 'summary')).toBe(false)
    resume.skills = 'Python, SQL'
    resume.experience[0].role = 'Developer'
    expect(filledCount(resume)).toBe(2) // a job title without a company is not a finished entry yet
    resume.experience[0].company = 'Acme'
    expect(filledCount(resume)).toBe(3)
  })

  it('lists everything required before download', () => {
    const resume = emptyResume(USER)
    const first = validateResume(resume)
    expect(first.ok).toBe(false)
    expect(first.missing.map((issue) => issue.section)).toEqual(['personal', 'summary', 'education', 'skills', 'experience'])

    resume.personal.phone = 'call me'
    expect(validateResume(resume).fields.personal.phone).toBe('Enter a valid phone number')

    Object.assign(resume.personal, { phone: '+91 98765 43210', location: 'Hyderabad' })
    resume.summary = 'Developer.'
    resume.skills = 'React'
    Object.assign(resume.education[0], { degree: 'B.Tech', school: 'JNTU' })
    resume.projects = [{ id: 'p', name: 'ApplyMate', tech: '', link: '', details: 'Job tracker' }]
    expect(validateResume(resume)).toMatchObject({ ok: true, missing: [] })
  })

  it('needs a name and an email for the personal section', () => {
    const resume = emptyResume({ full_name: 'Alice', email: '' })
    expect(isSectionFilled(resume, 'personal')).toBe(false)
  })

  it('parses skills and bullet points', () => {
    expect(parseSkills('React, FastAPI\n SQL ,, ')).toEqual(['React', 'FastAPI', 'SQL'])
    expect(parseBullets('- Built X\n• Led Y\n\n* Shipped Z\nPlain line')).toEqual(['Built X', 'Led Y', 'Shipped Z', 'Plain line'])
  })

  it('round-trips a draft and ignores corrupt storage', () => {
    const resume = emptyResume(USER)
    resume.summary = 'Hello'
    expect(saveDraft(resume)).toBe(true)
    expect(loadDraft().summary).toBe('Hello')

    window.localStorage.setItem(DRAFT_KEY, '{not json')
    expect(loadDraft()).toBeNull()
  })

  it('fills in fields that an older draft is missing', () => {
    const draft = normalizeDraft({ personal: { fullName: 'Old Draft' }, summary: 'x' }, USER)
    expect(draft.personal.email).toBe('alice@example.com')
    expect(draft.template).toBe('classic')
    expect(Array.isArray(draft.projects)).toBe(true)
  })

  it('builds a safe PDF file name', () => {
    expect(pdfFileName({ personal: { fullName: 'Y. Abhiram / Gandhi' } })).toBe('Y_Abhiram_Gandhi_Resume')
    expect(pdfFileName({ personal: { fullName: '' } })).toBe('My_Resume')
  })
})
