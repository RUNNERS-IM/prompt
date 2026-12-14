// kit 계정 단추가 판다 얼굴(face.webp)을 불러온다. kit 안의 선언 파일은 node_modules 라 형식 검사에 들어오지 않으므로 같은 선언을 둔다.
declare module '*.webp' {
  const source: number | string
  export default source
}
