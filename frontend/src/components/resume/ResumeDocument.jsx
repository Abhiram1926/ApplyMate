import { contactLine, dateRange, filledItems, hasAnyContent, linkLine, parseBullets, parseSkills } from '../../utils/resumeBuilder'
import { cn } from '../../utils/cn'

/*
  The resume as a printable A4 page, in three looks. Only the visual theme changes between
  templates; the content and order are the same, so switching never loses anything.

  Sizes are in pt and the page is 210mm wide, so the browser's "Save as PDF" prints it 1:1.
  The on-screen preview scales it down with CSS `zoom` (see ResumeBuilderPage).
*/

const THEMES = {
  classic: {
    page: 'font-serif text-[#1a1a1a]',
    header: 'text-center',
    name: 'text-[22pt] font-bold tracking-wide',
    title: 'mt-0.5 text-[11pt] italic text-[#444]',
    contact: 'justify-center text-[9pt] text-[#333]',
    heading: 'mb-1.5 mt-4 border-b border-[#1a1a1a] pb-0.5 text-[10.5pt] font-bold uppercase tracking-wider',
    muted: 'text-[#444]',
    link: 'text-[#1a1a1a]',
  },
  modern: {
    page: 'font-sans text-[#1f2937]',
    header: 'border-b-2 border-[#4f46e5] pb-3 text-left',
    name: 'text-[24pt] font-extrabold tracking-tight text-[#4f46e5]',
    title: 'mt-0.5 text-[11.5pt] font-medium text-[#374151]',
    contact: 'text-[9pt] text-[#4b5563]',
    heading: 'mb-1.5 mt-4 border-l-[3px] border-[#4f46e5] pl-2 text-[10.5pt] font-bold uppercase tracking-wide text-[#4f46e5]',
    muted: 'text-[#4b5563]',
    link: 'text-[#4f46e5]',
  },
  minimal: {
    page: 'font-sans text-[#222]',
    header: 'text-left',
    name: 'text-[22pt] font-light tracking-[0.12em] uppercase',
    title: 'mt-1 text-[10.5pt] tracking-wide text-[#666]',
    contact: 'text-[9pt] text-[#666]',
    heading: 'mb-1.5 mt-5 text-[9pt] font-semibold uppercase tracking-[0.2em] text-[#888]',
    muted: 'text-[#666]',
    link: 'text-[#222]',
  },
}

function Row({ left, right, theme }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <div className="min-w-0 font-semibold">{left}</div>
      {right && <div className={cn('shrink-0 text-[9pt]', theme.muted)}>{right}</div>}
    </div>
  )
}

function Bullets({ value }) {
  const bullets = parseBullets(value)
  if (bullets.length === 0) return null
  return (
    <ul className="mt-0.5 list-disc space-y-0.5 pl-4 text-[9.5pt] leading-snug">
      {bullets.map((bullet, index) => <li key={index}>{bullet}</li>)}
    </ul>
  )
}

function joined(parts, separator = ' | ') {
  return parts.map((part) => part?.trim()).filter(Boolean).join(separator)
}

export default function ResumeDocument({ resume, className, style }) {
  const theme = THEMES[resume.template] ?? THEMES.classic
  const { personal } = resume
  const experience = filledItems(resume.experience)
  const education = filledItems(resume.education)
  const projects = filledItems(resume.projects)
  const certifications = filledItems(resume.certifications)
  const skills = parseSkills(resume.skills)
  const contact = contactLine(personal)
  const links = linkLine(personal)

  return (
    <article
      aria-label={`Resume preview, ${resume.template} template`}
      style={style}
      className={cn('resume-sheet box-border w-[210mm] min-h-[297mm] bg-white px-[16mm] py-[14mm] text-[10pt] leading-normal', theme.page, className)}
    >
      {!hasAnyContent(resume) ? (
        <p className="pt-24 text-center text-[11pt] text-[#888]">Your resume preview appears here as you fill in the form.</p>
      ) : (
        <>
          <header className={theme.header}>
            <h1 className={theme.name}>{personal.fullName?.trim() || 'Your Name'}</h1>
            {personal.title?.trim() && <p className={theme.title}>{personal.title}</p>}
            {(contact.length > 0 || links.length > 0) && (
              <p className={cn('mt-1.5 flex flex-wrap gap-x-2 gap-y-0.5', theme.contact)}>
                {[...contact, ...links].map((item, index) => (
                  <span key={`${item}-${index}`}>
                    {index > 0 && <span aria-hidden="true" className="mr-2">|</span>}
                    {item}
                  </span>
                ))}
              </p>
            )}
          </header>

          {resume.summary.trim() && (
            <section>
              <h2 className={theme.heading}>Summary</h2>
              <p className="whitespace-pre-line text-[9.5pt] leading-snug">{resume.summary.trim()}</p>
            </section>
          )}

          {experience.length > 0 && (
            <section>
              <h2 className={theme.heading}>Experience</h2>
              <div className="space-y-2.5">
                {experience.map((item) => (
                  <div key={item.id} className="break-inside-avoid">
                    <Row theme={theme} left={joined([item.role, item.company], ', ')} right={dateRange(item)} />
                    {item.location?.trim() && <p className={cn('text-[9pt] italic', theme.muted)}>{item.location}</p>}
                    <Bullets value={item.details} />
                  </div>
                ))}
              </div>
            </section>
          )}

          {projects.length > 0 && (
            <section>
              <h2 className={theme.heading}>Projects</h2>
              <div className="space-y-2.5">
                {projects.map((item) => (
                  <div key={item.id} className="break-inside-avoid">
                    <Row theme={theme} left={item.name} right={item.tech} />
                    {item.link?.trim() && <p className={cn('text-[9pt]', theme.link)}>{item.link}</p>}
                    <Bullets value={item.details} />
                  </div>
                ))}
              </div>
            </section>
          )}

          {skills.length > 0 && (
            <section>
              <h2 className={theme.heading}>Skills</h2>
              <p className="text-[9.5pt] leading-snug">{skills.join(', ')}</p>
            </section>
          )}

          {education.length > 0 && (
            <section>
              <h2 className={theme.heading}>Education</h2>
              <div className="space-y-1.5">
                {education.map((item) => (
                  <div key={item.id} className="break-inside-avoid">
                    <Row theme={theme} left={joined([item.degree, item.school], ', ')} right={dateRange(item)} />
                    {item.grade?.trim() && <p className={cn('text-[9pt]', theme.muted)}>{item.grade}</p>}
                  </div>
                ))}
              </div>
            </section>
          )}

          {certifications.length > 0 && (
            <section>
              <h2 className={theme.heading}>Certifications</h2>
              <ul className="list-disc space-y-0.5 pl-4 text-[9.5pt]">
                {certifications.map((item) => (
                  <li key={item.id}>{joined([item.name, item.issuer, item.year], ' – ')}</li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </article>
  )
}
