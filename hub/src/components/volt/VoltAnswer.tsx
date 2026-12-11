import { Fragment } from 'react'

/** Small semantic text vocabulary. React escapes every value. No HTML, model
 * links, remote embeds, scripts or executable widget definitions are accepted. */
function inline(text: string) {
  return text.split(/(\*\*[^*\n]+\*\*|`[^`\n]+`)/g).map((part, i) => part.startsWith('**') && part.endsWith('**') ? <strong key={i}>{part.slice(2, -2)}</strong> : part.startsWith('`') && part.endsWith('`') ? <code key={i}>{part.slice(1, -1)}</code> : <Fragment key={i}>{part}</Fragment>)
}
export function VoltAnswer({ text }: { text: string }) {
  return <>{text.split(/\n\s*\n/).map((block, i) => {
    const lines = block.split('\n')
    if (lines.every(line => /^[-*]\s+/.test(line))) return <ul key={i}>{lines.map((line, j) => <li key={j}>{inline(line.replace(/^[-*]\s+/, ''))}</li>)}</ul>
    if (lines.every(line => /^\d+[.)]\s+/.test(line))) return <ol key={i}>{lines.map((line, j) => <li key={j}>{inline(line.replace(/^\d+[.)]\s+/, ''))}</li>)}</ol>
    return <p key={i}>{inline(block.replace(/^#{1,4}\s+/, ''))}</p>
  })}</>
}
