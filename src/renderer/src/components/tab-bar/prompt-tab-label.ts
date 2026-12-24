import { stripLeadingAgentTitleDecoration } from '../../../../shared/agent-title-decoration'

// Prompt: 탭에는 세션 이름 앞 프로젝트 태그를 빼고 주제만 보인다(「[PROMPT] 개발」 → 「개발」).
// 프로젝트는 왼쪽 목록 묶음 이름으로 보인다. 2026-12-24 사용자 답 「창 전체 새 설계」 1C
// (12-01 의 「괄호만 빼기」를 바꿈). 에이전트가 제목 앞에 붙이는 상태 기호도 뺀다. 탭 아이콘이 그 상태를 보인다.
const LEADING_BRACKET_RE = /^\[([^\]\n]+)\]\s*/

export function promptTabLabel(title: string): string {
  const stripped = stripLeadingAgentTitleDecoration(title.trim())
  const match = LEADING_BRACKET_RE.exec(stripped)
  if (!match) {
    return stripped
  }
  const rest = stripped.slice(match[0].length)
  return rest.length > 0 ? rest : match[1].trim()
}
