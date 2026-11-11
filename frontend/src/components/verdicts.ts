import type { IconName } from '@/components/Icon'
import type { Metric, Verdict } from '@/api/types'
import { ptBR } from '@/i18n/pt-BR'

export type VerdictInfo = {
  verdict: Verdict
  abbreviation: string
  name: string
  className: string
  icon: IconName
  metricField: Exclude<keyof Metric, 'attempts'>
}

const verdictVisuals: [Verdict, string, IconName, VerdictInfo['metricField']][] = [
  ['Accepted', 'ec-v-ac', 'accepted', 'accepted'],
  ['WrongAnswer', 'ec-v-wa', 'wrongAnswer', 'wrongAnswer'],
  ['TimeLimit', 'ec-v-tle', 'timeLimit', 'timeLimit'],
  ['MemoryLimit', 'ec-v-mle', 'memoryLimit', 'memoryLimit'],
  ['RuntimeError', 'ec-v-re', 'runtimeError', 'runtimeError'],
  ['CompilationError', 'ec-v-ce', 'compilationError', 'compilationError'],
  ['IdlenessLimitExceeded', 'ec-v-ile', 'idlenessLimit', 'idlenessLimitExceeded'],
  ['SecurityViolation', 'ec-v-sv', 'securityViolation', 'securityViolation'],
]

export const verdicts: VerdictInfo[] = verdictVisuals.map(
  ([verdict, className, icon, metricField]) => ({
    verdict,
    ...ptBR.verdicts[verdict],
    className,
    icon,
    metricField,
  }),
)

export function verdictInfo(verdict: Verdict): VerdictInfo {
  const info = verdicts.find((candidate) => candidate.verdict === verdict)
  if (!info) throw new Error(`Unknown verdict ${verdict}`)
  return info
}

export type VerdictShare = {
  info: VerdictInfo
  count: number
  percent: number
  shareWidth: number
  barWidth: number
}

const ratio = (part: number, whole: number) => (whole > 0 ? (part / whole) * 100 : 0)

export function verdictShares(metric: Metric): VerdictShare[] {
  const counts = verdicts.map((info) => metric[info.metricField])
  const largestCount = Math.max(...counts)
  return verdicts.map((info, index) => {
    const count = counts[index]
    return {
      info,
      count,
      percent: Math.round(ratio(count, metric.attempts)),
      shareWidth: ratio(count, metric.attempts),
      barWidth: ratio(count, largestCount),
    }
  })
}

export function acceptanceRate(metric: Metric): number | null {
  return metric.attempts > 0 ? Math.round(ratio(metric.accepted, metric.attempts)) : null
}
