import type { Verdict as VerdictName } from '@/api/types'
import { Icon } from '@/components/Icon'
import { verdictInfo } from '@/components/verdicts'

type VerdictProps = { verdict: VerdictName }

export function Verdict({ verdict }: VerdictProps) {
  const { abbreviation, name, className, icon } = verdictInfo(verdict)
  return (
    <span className={`ec-verdict ${className}`} title={name}>
      <Icon name={icon} />
      <span>{abbreviation}</span>
      <span className="ec-sr"> — {name}</span>
    </span>
  )
}
