import { Fragment } from 'react'

/*
  Renders the small subset of Markdown that AI replies usually contain:
  paragraphs, "- " / "* " / "1. " lists, **bold** and `code`.

  SECURITY: we never use dangerouslySetInnerHTML. Text is split into React elements,
  and React escapes all text, so an AI reply containing "<script>" is shown as text,
  never executed (no XSS).
*/
function inline(text) {
  // Split on **bold**, `code` and citation markers like [S1] or [S1, S3], keeping the delimiters.
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`|\[S\d+(?:\s*,\s*S\d+)*\])/g).map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**')) return <strong key={index}>{part.slice(2, -2)}</strong>
    if (part.startsWith('`') && part.endsWith('`')) return <code key={index} className="rounded bg-slate-100 px-1 text-[0.9em]">{part.slice(1, -1)}</code>
    if (/^\[S\d+/.test(part)) {
      const labels = part.slice(1, -1).split(/\s*,\s*/)
      return (
        <sup key={index} className="ml-0.5">
          {labels.map((label) => (
            <span key={label} className="mr-0.5 rounded bg-primary-100 px-1 text-[10px] font-semibold text-primary-800" aria-label={`source ${label}`}>{label}</span>
          ))}
        </sup>
      )
    }
    return <Fragment key={index}>{part}</Fragment>
  })
}

export function toBlocks(text) {
  const blocks = []
  for (const rawLine of text.replace(/\r/g, '').split('\n')) {
    const line = rawLine.trimEnd()
    const bullet = line.match(/^\s*[-*•]\s+(.*)$/)
    const numbered = line.match(/^\s*\d+[.)]\s+(.*)$/)
    const heading = line.match(/^#{1,4}\s+(.*)$/)
    const last = blocks[blocks.length - 1]
    if (bullet || numbered) {
      const type = bullet ? 'ul' : 'ol'
      const item = (bullet ?? numbered)[1]
      if (last?.type === type) last.items.push(item)
      else blocks.push({ type, items: [item] })
    } else if (heading) {
      blocks.push({ type: 'h', text: heading[1] })
    } else if (line.trim() === '') {
      blocks.push({ type: 'break' })
    } else if (last?.type === 'p') {
      last.text += `\n${line}`
    } else {
      blocks.push({ type: 'p', text: line })
    }
  }
  return blocks.filter((block) => block.type !== 'break')
}

export default function FormattedText({ text, className }) {
  return (
    <div className={className}>
      {toBlocks(text).map((block, index) => {
        if (block.type === 'ul' || block.type === 'ol') {
          const List = block.type
          return (
            <List key={index} className={`${block.type === 'ul' ? 'list-disc' : 'list-decimal'} my-2 space-y-1 pl-5`}>
              {block.items.map((item, itemIndex) => <li key={itemIndex}>{inline(item)}</li>)}
            </List>
          )
        }
        if (block.type === 'h') return <p key={index} className="mb-1 mt-3 font-semibold">{inline(block.text)}</p>
        return <p key={index} className="my-2 whitespace-pre-wrap first:mt-0 last:mb-0">{inline(block.text)}</p>
      })}
    </div>
  )
}
