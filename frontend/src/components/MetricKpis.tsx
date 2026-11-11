import type { Metric } from '@/api/types'
import { acceptanceRate } from '@/components/verdicts'
import { ptBR } from '@/i18n/pt-BR'

const kpiGridStyle = { gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 12 }

type MetricKpisProps = { metric: Metric }

export function MetricKpis({ metric }: MetricKpisProps) {
  const rate = acceptanceRate(metric)
  const kpis = [
    { label: ptBR.metrics.attempts, value: String(metric.attempts) },
    { label: ptBR.metrics.accepted, value: String(metric.accepted) },
    { label: ptBR.metrics.acceptanceRate, value: rate === null ? ptBR.metrics.noRate : `${rate}%` },
  ]
  return (
    <div className="ec-grid" style={kpiGridStyle}>
      {kpis.map(({ label, value }) => (
        <div className="ec-card ec-kpi" key={label}>
          <span className="ec-kpi__v">{value}</span>
          <span className="ec-kpi__l">{label}</span>
        </div>
      ))}
    </div>
  )
}
