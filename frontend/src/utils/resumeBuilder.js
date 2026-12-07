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

/*
  What a resume must have before it can be downloaded (see validateResume):
    required: true      -> the section must be filled
    oneOf: 'work'       -> at least ONE section of the group (experience OR projects), so freshers
                           can show projects instead of jobs
*/
export const SECTIONS = [
  { id: 'personal', title: 'Personal information', required: true },
  { id: 'summary', title: 'Professional summary', required: true },
  { id: 'experience', title: 'Work experience', oneOf: 'work', oneOfLabel: 'or projects' },
  { id: 'education', title: 'Education', required: true },
  { id: 'skills', title: 'Skills', required: true },
  { id: 'projects', title: 'Projects', oneOf: 'work', oneOfLabel: 'or work experience' },
  { id: 'certifications', title: 'Certifications' },
]

// Contact details a recruiter needs to reach you.
export const REQUIRED_PERSONAL = ['fullName', 'email', 'phone', 'location']

// Fields of the sections that can have several entries. Used by the form and by emptiness checks.
export const REPEATABLE = {
  experience: {
    noun: 'experience',
    required: ['role', 'company'],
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
    required: ['degree', 'school'],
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
    required: ['name', 'details'],
    fields: [
      { key: 'name', label: 'Project name' },
      { key: 'tech', label: 'Technologies', placeholder: 'React, FastAPI, PostgreSQL' },
      { key: 'link', label: 'Link (optional)' },
      { key: 'details', label: 'What it does', hint: 'One point per line.', multiline: true },
    ],
  },
  certifications: {
    noun: 'certification',
    required: ['name'],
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

// An entry counts once its required fields are filled (a half-filled entry doesn't).
export function completeItems(section, items) {
  const required = REPEATABLE[section]?.required ?? []
  return filledItems(items).filter((item) => required.every((key) => text(item[key])))
}

export function isSectionFilled(resume, id) {
  switch (id) {
    case 'personal':
      return REQUIRED_PERSONAL.every((key) => text(resume.personal[key]))
    case 'summary':
      return Boolean(text(resume.summary))
    case 'skills':
      return parseSkills(resume.skills).length > 0
    default:
      return completeItems(id, resume[id]).length > 0
  }
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE = /^[+()\d\s-]{7,20}$/

/*
  Everything that must be fixed before the PDF can be downloaded:
    fields   { personal: { email: 'message' }, items: { [entryId]: { company: 'message' } } }
    missing  [{ section, message }]  one line per problem, in form order, for the summary list
  ok is true when nothing is missing.
*/
export function validateResume(resume) {
  const fields = { personal: {}, items: {}, sections: {} }
  const missing = []
  const add = (section, message) => missing.push({ section, message })

  const personal = resume.personal
  const labels = { fullName: 'Full name', email: 'Email', phone: 'Phone', location: 'City, country' }
  for (const key of REQUIRED_PERSONAL) {
    if (!text(personal[key])) fields.personal[key] = `${labels[key]} is required`
  }
  if (text(personal.email) && !EMAIL.test(text(personal.email))) fields.personal.email = 'Enter a valid email address'
  if (text(personal.phone) && !PHONE.test(text(personal.phone))) fields.personal.phone = 'Enter a valid phone number'
  const empty = REQUIRED_PERSONAL.filter((key) => !text(personal[key])).map((key) => (key === 'location' ? 'city' : labels[key].toLowerCase()))
  const invalid = ['email', 'phone'].filter((key) => text(personal[key]) && fields.personal[key]).map((key) => `a valid ${key}`)
  if (empty.length || invalid.length) add('personal', `Add ${[...empty, ...invalid].join(', ')}`)

  if (!text(resume.summary)) {
    fields.sections.summary = 'Write a short professional summary'
    add('summary', 'Write 2 to 3 lines about yourself')
  }

  // Started entries must have their key fields.
  for (const [section, config] of Object.entries(REPEATABLE)) {
    filledItems(resume[section]).forEach((item, index) => {
      const itemErrors = {}
      for (const key of config.required) {
        if (!text(item[key])) itemErrors[key] = `${config.fields.find((field) => field.key === key).label} is required`
      }
      if (Object.keys(itemErrors).length) {
        fields.items[item.id] = itemErrors
        add(section, `${config.noun[0].toUpperCase() + config.noun.slice(1)} ${index + 1}: ${Object.values(itemErrors).join(', ')}`)
      }
    })
  }

  if (completeItems('education', resume.education).length === 0 && !filledItems(resume.education).length) {
    fields.sections.education = 'Add at least one education entry'
    add('education', 'Add at least one education entry')
  }
  if (parseSkills(resume.skills).length === 0) {
    fields.sections.skills = 'List at least one skill'
    add('skills', 'List at least one skill')
  }
  if (!filledItems(resume.experience).length && !filledItems(resume.projects).length) {
    fields.sections.experience = 'Add a job or internship, or a project below'
    fields.sections.projects = 'Add a project, or a job or internship above'
    add('experience', 'Add work experience or at least one project')
  }

  return { ok: missing.length === 0, fields, missing }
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
