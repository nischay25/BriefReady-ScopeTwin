export const workspaceLinks = [
  ['overview', 'Overview'],
  ['review', 'Requirements'],
  ['relationships-title', 'Relationships'],
  ['scope-twin', 'ScopeTwin'],
  ['scope-impact-title', 'Scope Impact'],
  ['scope-changes', 'Scope Changes'],
  ['questions-title', 'Client Questions'],
  ['brief', 'Final Brief'],
] as const

export type WorkspaceSection = typeof workspaceLinks[number][0]
