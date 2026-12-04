// 정식 윈도 판에는 운영체제 인증서가 없다. 자동 업데이트는 앱 안의 공개 키로 별도로 검사한다.
// 서명값이 들어간 업데이트 목록은 설치 파일을 만든 뒤 prompt-release.yml에서 쓴다.
const base = require('../electron-builder.config.cjs')

const { publisherName: _publisherName, ...signtoolOptions } = base.win?.signtoolOptions ?? {}

module.exports = {
  ...base,
  win: {
    ...base.win,
    signtoolOptions,
    verifyUpdateCodeSignature: false
  }
}
