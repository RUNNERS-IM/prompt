import { stripLeadingAgentTitleDecoration } from '../../../../shared/agent-title-decoration'

// Prompt: session names like "[PROMPT] 개발" read as "개발" in tabs. The status glyph the
// agent puts in front of its title is dropped too, since the tab icon already shows that state.
const LEADING_BRACKET_RE = /^\[([^\]\n]+)\]\s*/

export function promptTabLabel(title: string): string {
  const stripped = stripLeadingAgentTitleDecoration(title.trim())
  const match = LEADING_BRACKET_RE.exec(stripped)
  if (!match) {
    return stripped
  }
  return stripped.slice(match[0].length) || stripped
}
