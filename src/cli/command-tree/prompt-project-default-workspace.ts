/**
 * 프로젝트의 기본 작업 공간: 기본(main) 작업 공간이 있으면 그것, 없으면 보관하지 않은 작업 공간이
 * 하나뿐일 때만 그것. 둘 이상이면 고르지 않는다(null) — 엉뚱한 곳에 세션을 여는 것보다 낫다.
 */
export function pickProjectDefaultWorktree<
  T extends { repoId: string; isMainWorktree: boolean; isArchived?: boolean }
>(worktrees: readonly T[], repoId: string): T | null {
  const own = worktrees.filter(
    (worktree) => worktree.repoId === repoId && worktree.isArchived !== true
  )
  return own.find((worktree) => worktree.isMainWorktree) ?? (own.length === 1 ? own[0] : null)
}
