import type { Me } from '@/api/types'

export function displayNameOf(session: Me): string {
  return session.githubName ?? session.username
}

export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  const nameWords = words.filter((word) => !word.endsWith('.'))
  const significant = nameWords.length > 0 ? nameWords : words
  if (significant.length === 0) return ''
  if (significant.length === 1) return significant[0].slice(0, 2).toUpperCase()
  return (significant[0][0] + significant[significant.length - 1][0]).toUpperCase()
}
