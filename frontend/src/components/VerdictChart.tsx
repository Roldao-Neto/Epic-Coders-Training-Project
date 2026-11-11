import type { CSSProperties } from 'react'
import type { Metric } from '@/api/types'
import { gap } from '@/components/gap'
import { verdictShares } from '@/components/verdicts'
import { Verdict } from '@/components/Verdict'
import { ptBR } from '@/i18n/pt-BR'

const widthStyle = (percent: number) => ({ '--w': `${percent.toFixed(1)}%` }) as CSSProperties

type VerdictChartProps = { title: string; metric: Metric }

export function VerdictChart({ title, metric }: VerdictChartProps) {
  const shares = verdictShares(metric)
  return (
    <div className="ec-card">
      <figure className="ec-stack" style={{ ...gap(14), margin: 0 }}>
        <figcaption className="ec-row ec-between">
          <span className="ec-h3">{title}</span>
          <span className="ec-mono ec-muted">{ptBR.metrics.attemptsCount(metric.attempts)}</span>
        </figcaption>
        <div className="ec-stackbar" aria-hidden="true">
          {shares
            .filter((share) => share.count > 0)
            .map((share) => (
              <span
                key={share.info.verdict}
                className={share.info.className}
                style={widthStyle(share.shareWidth)}
              />
            ))}
        </div>
        <div className="ec-chart" role="list">
          {shares.map(({ info, count, percent, barWidth }) => (
            <div
              key={info.verdict}
              className={`ec-chart__row ${info.className}`}
              role="listitem"
              aria-label={ptBR.metrics.rowLabel(info.abbreviation, count, percent)}
            >
              <Verdict verdict={info.verdict} />
              <div className="ec-chart__track">
                <div className="ec-chart__bar" style={widthStyle(barWidth)} />
              </div>
              <span className="ec-chart__val">
                {count} <small>{percent}%</small>
              </span>
            </div>
          ))}
        </div>
      </figure>
    </div>
  )
}
