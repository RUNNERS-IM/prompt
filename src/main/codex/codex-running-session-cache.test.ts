import { expect, it } from 'vitest'
import { readCodexResumeId } from './codex-running-session-cache'

const ID = '0195f2ce-1111-4000-8000-00000000000a'

it('reads an explicit Codex resume id with the existing argument parser', () => {
  expect(readCodexResumeId(`/bin/codex -c tui.resume_cwd=current resume "${ID}"`)).toBe(ID)
})

it('ignores ids in free-form prompt text and non-resume commands', () => {
  expect(readCodexResumeId(`/bin/codex -- resume ${ID}`)).toBeUndefined()
  expect(readCodexResumeId(`/bin/codex fork ${ID}`)).toBeUndefined()
  expect(readCodexResumeId('/bin/codex resume --last')).toBeUndefined()
})
