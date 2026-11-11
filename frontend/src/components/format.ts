import { ptBR } from '@/i18n/pt-BR'

const dateFormatter = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })

const secondsPerMinute = 60
const secondsPerHour = 3600
const secondsPerDay = 86400
const relativeDaysLimit = 30

const twoDigits = (value: number) => String(value).padStart(2, '0')

export function formatDate(iso: string): string {
  return dateFormatter.format(new Date(iso))
}

export function formatDuration(seconds: number): string {
  const hours = Math.floor(seconds / secondsPerHour)
  const minutes = Math.floor((seconds % secondsPerHour) / secondsPerMinute)
  const remainingSeconds = seconds % secondsPerMinute
  return hours > 0
    ? `${hours}:${twoDigits(minutes)}:${twoDigits(remainingSeconds)}`
    : `${twoDigits(minutes)}:${twoDigits(remainingSeconds)}`
}

export function formatTotalDuration(seconds: number): string {
  const totalMinutes = Math.round(seconds / secondsPerMinute)
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60
  return hours > 0 ? ptBR.duration.total(hours, twoDigits(minutes)) : ptBR.duration.minutes(minutes)
}

export function formatPosition(index: number): string {
  return twoDigits(index + 1)
}

export function formatRelative(iso: string, now: Date = new Date()): string {
  const elapsedSeconds = Math.floor((now.getTime() - new Date(iso).getTime()) / 1000)
  if (elapsedSeconds < secondsPerMinute) return ptBR.relativeTime.now
  if (elapsedSeconds < secondsPerHour) return ptBR.relativeTime.minutes(Math.floor(elapsedSeconds / secondsPerMinute))
  if (elapsedSeconds < secondsPerDay) return ptBR.relativeTime.hours(Math.floor(elapsedSeconds / secondsPerHour))
  const days = Math.floor(elapsedSeconds / secondsPerDay)
  return days <= relativeDaysLimit ? ptBR.relativeTime.days(days) : formatDate(iso)
}

const minutesSecondsPattern = /^(\d{1,4}):([0-5]\d)$/
const hoursMinutesSecondsPattern = /^(\d{1,2}):([0-5]\d):([0-5]\d)$/

export function parseDuration(text: string): number | null {
  const trimmed = text.trim()
  const short = minutesSecondsPattern.exec(trimmed)
  if (short) return Number(short[1]) * secondsPerMinute + Number(short[2])
  const long = hoursMinutesSecondsPattern.exec(trimmed)
  if (long) return Number(long[1]) * secondsPerHour + Number(long[2]) * secondsPerMinute + Number(long[3])
  return null
}
