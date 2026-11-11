import { gap } from '@/components/gap'
import { ptBR } from '@/i18n/pt-BR'

const titleWidths = ['60%', '53%', '46%']

type LoadingListProps = {
  label?: string
}

export function LoadingList({ label = ptBR.states.loading }: LoadingListProps) {
  return (
    <div className="ec-stack">
      <span className="ec-skel ec-skel--lg" style={{ width: '40%' }} />
      <div className="ec-list" aria-busy="true" aria-label={label}>
        {titleWidths.map((width) => (
          <div className="ec-li" key={width}>
            <span className="ec-skel ec-skel--circle" />
            <div className="ec-grow ec-stack" style={gap(8)}>
              <span className="ec-skel" style={{ width }} />
              <span className="ec-skel" style={{ width: '30%', height: 10 }} />
            </div>
          </div>
        ))}
      </div>
      <span className="ec-sr" role="status">
        {label}
      </span>
    </div>
  )
}
