import { describe, expect, it } from 'vitest'
import { isPromptClaudeSessionCopyCommand, promptClaudeSessionCopyCommand } from './prompt-windows'

const ID = 'fb734d47-9c9f-462d-a948-faab45a52682'

describe('Claude session copy command', () => {
  it('resumes the session under a new id', () => {
    expect(promptClaudeSessionCopyCommand(ID)).toBe(`claude --resume ${ID} --fork-session`)
  })

  it('builds nothing from text that is not a session id', () => {
    expect(promptClaudeSessionCopyCommand('abc')).toBeNull()
    expect(promptClaudeSessionCopyCommand(`${ID}; rm -rf ~`)).toBeNull()
  })

  it('lets main run only commands built here', () => {
    expect(isPromptClaudeSessionCopyCommand(`claude --resume ${ID} --fork-session`)).toBe(true)
    expect(isPromptClaudeSessionCopyCommand(`claude --resume ${ID}`)).toBe(false)
    expect(isPromptClaudeSessionCopyCommand(`claude --resume ${ID} --fork-session; ls`)).toBe(false)
    expect(isPromptClaudeSessionCopyCommand('echo hi')).toBe(false)
  })
})

it('공백 이름은 생략하고 이름에 든 기호는 한 인수로 유지한다', () => {
  expect(promptClaudeSessionCopyCommand(ID, '   ')).toBe(promptClaudeSessionCopyCommand(ID))
  for (const shell of ['posix', 'powershell', 'cmd'] as const) {
    for (const name of [
      "[러너스] '홈' $1",
      '첫 줄\n다음 줄',
      '경로\\이름',
      '이름 " & echo $HOME',
      '‘안녕’',
      "작업'; echo $HOME; #",
      '따옴표"와 경로\\',
      '한글 %PATH% !이름! ^ | >'
    ]) {
      const command = promptClaudeSessionCopyCommand(ID, name, shell)!
      expect(command).toContain('--name ')
      expect(command).not.toMatch(/[\r\n]/)
      expect(isPromptClaudeSessionCopyCommand(command, shell)).toBe(true)
      for (const suffix of ['; echo 1', ' && echo 2', '\n다음', ' --extra']) {
        expect(isPromptClaudeSessionCopyCommand(command + suffix, shell)).toBe(false)
      }
    }
  }
})

it('이름을 둘러싼 따옴표를 없애거나 이어 붙인 명령은 거절한다', () => {
  const base = promptClaudeSessionCopyCommand(ID)
  expect(promptClaudeSessionCopyCommand(ID, '한글 이름')).toBe(`${base} --name '한글 이름'`)
  for (const arg of ['hello', "'이름' && echo '끝'", "'제목' --name '두번째'", "'$HOME'\n명령"]) {
    expect(isPromptClaudeSessionCopyCommand(`${base} --name ${arg}`)).toBe(false)
  }
})
