import type { Metric } from '@/api/types'
import { KpiGrid } from '@/components/KpiGrid'
import { acceptanceRate } from '@/components/verdicts'
import { ptBR } from '@/i18n/pt-BR'

type MetricKpisProps = { metric: Metric }

export function MetricKpis({ metric }: MetricKpisProps) {
  const rate = acceptanceRate(metric)
  return (
    <KpiGrid
      kpis={[
        { label: ptBR.metrics.attempts, value: String(metric.attempts) },
        { label: ptBR.metrics.accepted, value: String(metric.accepted) },
        { label: ptBR.metrics.acceptanceRate, value: rate === null ? ptBR.metrics.noRate : `${rate}%` },
      ]}
    />
  )
}
