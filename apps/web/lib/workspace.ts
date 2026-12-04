export const WORKSPACES = [
  { id: 'a', label: 'Workspace A', token: 'test-token-workspace-a' },
  { id: 'b', label: 'Workspace B', token: 'test-token-workspace-b' },
] as const

export type Workspace = (typeof WORKSPACES)[number]

const storageKey = 'active-workspace'

export function readWorkspace(): Workspace {
  if (typeof window === 'undefined') return WORKSPACES[0]
  const storedId = window.localStorage.getItem(storageKey)
  return WORKSPACES.find((workspace) => workspace.id === storedId) ?? WORKSPACES[0]
}

export function writeWorkspace(id: string) {
  window.localStorage.setItem(storageKey, id)
}
