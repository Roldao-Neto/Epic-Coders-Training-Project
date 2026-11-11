import { screen } from '@testing-library/react'

export async function findToast(title: string): Promise<HTMLElement> {
  const titleElement = await screen.findByText(title)
  const card = titleElement.closest<HTMLElement>('.ec-toast')
  if (!card) throw new Error(`"${title}" is not inside a toast`)
  return card
}
