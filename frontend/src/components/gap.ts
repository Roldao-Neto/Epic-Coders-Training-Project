import type { CSSProperties } from 'react'

export function gap(pixels: number): CSSProperties {
  return { '--g': `${pixels}px` } as CSSProperties
}
