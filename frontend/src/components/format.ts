const dateFormatter = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })

export function formatDate(iso: string): string {
  return dateFormatter.format(new Date(iso))
}
