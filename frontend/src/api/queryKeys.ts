export const queryKeys = {
  teams: ['teams'] as const,
  team: (id: number) => ['teams', id] as const,
  teamMetrics: (id: number) => ['teams', id, 'metrics'] as const,
  studyGroups: ['study-groups'] as const,
  studyGroup: (id: number) => ['study-groups', id] as const,
  user: (id: number) => ['users', id] as const,
}
