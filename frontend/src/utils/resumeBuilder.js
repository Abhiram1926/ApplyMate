/*
  Data model and helpers for the Resume Builder.

  Everything lives in the browser: the draft is saved to localStorage on this device only, so
  nothing is sent to the server until the user downloads the PDF and uploads it themselves.
*/

export const TEMPLATES = [
  { id: 'classic', label: 'Classic', hint: 'Serif, centered header' },
  { id: 'modern', label: 'Modern', hint: 'Accent color, left aligned' },
  { id: 'minimal', label: 'Minimal', hint: 'Light and airy' },
]

export const DRAFT_KEY = 'applymate.resumeDraft'

export const SECTIONS = [
  { id: 'personal', title: 'Personal information', required: true },
  { id: 'summary', title: 'Professional summary' },
  { id: 'experience', title: 'Work experience' },
  { id: 'education', title: 'Education' },
  { id: 'skills', title: 'Skills' },
  { id: 'projects', title: 'Projects' },
  { id: 'certifications', title: 'Certifications' },
]

// Fields of the sections that can have several entries. Used by the form and by emptiness checks.
export const REPEATABLE = {
  experience: {
    noun: 'experience',
    fields: [
      { key: 'role', label: 'Job title' },
      { key: 'company', label: 'Company' },
      { key: 'location', label: 'Location' },
      { key: 'start', label: 'Start', placeholder: 'Jan 2024' },
      { key: 'end', label: 'End', placeholder: 'Present' },
      { key: 'details', label: 'What you did', hint: 'One point per line. Start with a verb and add numbers where you can.', multiline: true },
    ],
  },
  education: {
    noun: 'education',
    fields: [
      { key: 'degree', label: 'Degree' },
      { key: 'school', label: 'College / university' },
      { key: 'start', label: 'Start', placeholder: '2021' },
      { key: 'end', label: 'End', placeholder: '2025' },
      { key: 'grade', label: 'Grade / CGPA', placeholder: '8.2 CGPA' },
    ],
  },
  projects: {
    noun: 'project',
    fields: [
      { key: 'name', label: 'Project name' },
      { key: 'tech', label: 'Technologies', placeholder: 'React, FastAPI, PostgreSQL' },
      { key: 'link', label: 'Link (optional)' },
      { key: 'details', label: 'What it does', hint: 'One point per line.', multiline: true },
    ],
  },
  certifications: {
    noun: 'certification',
    fields: [
      { key: 'name', label: 'Certification' },
      { key: 'issuer', label: 'Issued by' },
      { key: 'year', label: 'Year' },
    ],
  },
}

let counter = 0
export function newItem(section) {
  counter += 1
  const item = { id: `${section}-${Date.now().toString(36)}-${counter}` }
  for (const field of REPEATABLE[section].fields) item[field.key] = ''
  return item
}

export function emptyResume(user) {
  return {
    template: 'classic',
    personal: {
      fullName: user?.full_name ?? '',
      title: user?.target_role ?? '',
      email: user?.email ?? '',
      phone: '',
      location: '',
      linkedin: '',
      github: '',
      website: '',
    },
    summary: '',
    experience: [newItem('experience')],
    education: [newItem('education')],
    skills: '',
    projects: [],
    certifications: [],
  }
}

const text = (value) => (typeof value === 'string' ? value.trim() : '')

export function isItemEmpty(item) {
  return Object.entries(item).every(([key, value]) => key === 'id' || !text(value))
}

export function filledItems(items) {
  return (items ?? []).filter((item) => !isItemEmpty(item))
}

// "React, FastAPI\nSQL" -> ['React', 'FastAPI', 'SQL']
export function parseSkills(value) {
  return text(value)
    .split(/[,\n]/)
    .map((skill) => skill.trim())
    .filter(Boolean)
}

// "- Built X\n• Led Y" -> ['Built X', 'Led Y']
export function parseBullets(value) {
  return text(value)
    .split('\n')
    .map((line) => line.replace(/^\s*[-•*–]\s*/, '').trim())
    .filter(Boolean)
}

export function isSectionFilled(resume, id) {
  switch (id) {
    case 'personal':
      return Boolean(text(resume.personal.fullName) && text(resume.personal.email))
    case 'summary':
      return Boolean(text(resume.summary))
    case 'skills':
      return parseSkills(resume.skills).length > 0
    default:
      return filledItems(resume[id]).length > 0
  }
}

export function filledCount(resume) {
  return SECTIONS.filter((section) => isSectionFilled(resume, section.id)).length
}

export function hasAnyContent(resume) {
  return SECTIONS.some((section) => isSectionFilled(resume, section.id)) || Object.values(resume.personal).some((value) => text(value))
}

export function contactLine(personal) {
  return [personal.location, personal.phone, personal.email].map(text).filter(Boolean)
}

export function linkLine(personal) {
  return [personal.linkedin, personal.github, personal.website].map(text).filter(Boolean)
}

export function dateRange(item) {
  return [item.start, item.end].map(text).filter(Boolean).join(' – ')
}

// ---- draft storage (localStorage can be blocked or full, so every call is guarded) ----

export function loadDraft() {
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY)
    if (!raw) return null
    const draft = JSON.parse(raw)
    if (!draft || typeof draft !== 'object' || !draft.personal) return null
    return draft
  } catch {
    return null
  }
}

export function saveDraft(resume) {
  try {
    window.localStorage.setItem(DRAFT_KEY, JSON.stringify(resume))
    return true
  } catch {
    return false
  }
}

export function clearDraft() {
  try {
    window.localStorage.removeItem(DRAFT_KEY)
  } catch {
    /* nothing to clear */
  }
}

// A saved draft may come from an older version of the builder: fill in anything that is missing.
export function normalizeDraft(draft, user) {
  const base = emptyResume(user)
  return {
    ...base,
    ...draft,
    personal: { ...base.personal, ...draft.personal },
    experience: Array.isArray(draft.experience) ? draft.experience : base.experience,
    education: Array.isArray(draft.education) ? draft.education : base.education,
    projects: Array.isArray(draft.projects) ? draft.projects : [],
    certifications: Array.isArray(draft.certifications) ? draft.certifications : [],
  }
}

export function pdfFileName(resume) {
  const name = text(resume.personal.fullName).replace(/[^\w\s-]/g, '').replace(/\s+/g, '_')
  return `${name || 'My'}_Resume`
}
