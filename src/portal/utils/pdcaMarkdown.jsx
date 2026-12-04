import { Fragment } from 'react'

function renderInlineMarkdown(text) {
  const tokens = []
  const str = String(text || '')
  const regex = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g
  let lastIdx = 0
  let match = regex.exec(str)
  let keyIdx = 0

  while (match !== null) {
    if (match.index > lastIdx) {
      tokens.push(<Fragment key={`t-${keyIdx++}`}>{str.slice(lastIdx, match.index)}</Fragment>)
    }
    const token = match[0]
    if (token.startsWith('**') && token.endsWith('**')) {
      tokens.push(<strong key={`b-${keyIdx++}`}>{token.slice(2, -2)}</strong>)
    } else if (token.startsWith('*') && token.endsWith('*')) {
      tokens.push(<em key={`i-${keyIdx++}`}>{token.slice(1, -1)}</em>)
    } else if (token.startsWith('`') && token.endsWith('`')) {
      tokens.push(
        <code key={`c-${keyIdx++}`} className="pdca-md-code">
          {token.slice(1, -1)}
        </code>
      )
    }
    lastIdx = match.index + token.length
    match = regex.exec(str)
  }

  if (lastIdx < str.length) {
    tokens.push(<Fragment key={`t-${keyIdx++}`}>{str.slice(lastIdx)}</Fragment>)
  }

  return tokens
}

export default function PdcaMarkdown({ content }) {
  if (!content) return null

  const blocks = String(content).split(/\n{2,}/)

  return (
    <div className="pdca-md">
      {blocks.map((block, bIdx) => {
        const lines = block
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean)
        if (lines.length === 0) return null

        const segments = []
        let currentList = null
        let listKind = null

        lines.forEach((line) => {
          const headingMatch = /^(#{1,6})\s+(.+)$/.exec(line)
          const bulletMatch = /^[•*-]\s+(.+)$/.exec(line)
          const orderedMatch = /^\d+[.)]\s+(.+)$/.exec(line)

          if (headingMatch) {
            if (currentList) {
              segments.push({ kind: listKind, items: currentList })
              currentList = null
              listKind = null
            }
            const level = Math.min(headingMatch[1].length, 3)
            segments.push({ kind: 'heading', level, text: headingMatch[2] })
          } else if (bulletMatch) {
            if (currentList && listKind !== 'ul') {
              segments.push({ kind: listKind, items: currentList })
              currentList = null
            }
            if (!currentList) {
              currentList = []
              listKind = 'ul'
            }
            currentList.push(bulletMatch[1])
          } else if (orderedMatch) {
            if (currentList && listKind !== 'ol') {
              segments.push({ kind: listKind, items: currentList })
              currentList = null
            }
            if (!currentList) {
              currentList = []
              listKind = 'ol'
            }
            currentList.push(orderedMatch[1])
          } else {
            if (currentList) {
              segments.push({ kind: listKind, items: currentList })
              currentList = null
              listKind = null
            }
            segments.push({ kind: 'p', text: line })
          }
        })

        if (currentList) {
          segments.push({ kind: listKind, items: currentList })
        }

        return (
          <div key={`b-${bIdx}`} className="pdca-md-block">
            {segments.map((seg, sIdx) => {
              if (seg.kind === 'heading') {
                if (seg.level === 1) {
                  return (
                    <h4 key={sIdx} className="pdca-md-h1">
                      {renderInlineMarkdown(seg.text)}
                    </h4>
                  )
                }
                if (seg.level === 2) {
                  return (
                    <h5 key={sIdx} className="pdca-md-h2">
                      {renderInlineMarkdown(seg.text)}
                    </h5>
                  )
                }
                return (
                  <h6 key={sIdx} className="pdca-md-h3">
                    {renderInlineMarkdown(seg.text)}
                  </h6>
                )
              }
              if (seg.kind === 'ul') {
                return (
                  <ul key={sIdx} className="pdca-md-ul">
                    {seg.items.map((item, iIdx) => (
                      <li key={iIdx}>{renderInlineMarkdown(item)}</li>
                    ))}
                  </ul>
                )
              }
              if (seg.kind === 'ol') {
                return (
                  <ol key={sIdx} className="pdca-md-ol">
                    {seg.items.map((item, iIdx) => (
                      <li key={iIdx}>{renderInlineMarkdown(item)}</li>
                    ))}
                  </ol>
                )
              }
              return (
                <p key={sIdx} className="pdca-md-p">
                  {renderInlineMarkdown(seg.text)}
                </p>
              )
            })}
          </div>
        )
      })}
    </div>
  )
}
