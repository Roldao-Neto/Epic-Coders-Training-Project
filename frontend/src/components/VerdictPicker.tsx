import { useId } from 'react'
import type { Verdict as VerdictName } from '@/api/types'
import { Icon } from '@/components/Icon'
import { Verdict } from '@/components/Verdict'
import { verdicts } from '@/components/verdicts'
import { ptBR } from '@/i18n/pt-BR'

type VerdictPickerProps = {
  value: VerdictName | null
  onChange: (verdict: VerdictName) => void
  disabled?: boolean
}

export function VerdictPicker({ value, onChange, disabled = false }: VerdictPickerProps) {
  const groupName = useId()
  return (
    <fieldset className="m-0 min-w-0 border-0 p-0" disabled={disabled}>
      <legend className="ec-label mb-2 p-0">{ptBR.verdictPicker.legend}</legend>
      <div className="ec-vpick">
        {verdicts.map(({ verdict, abbreviation, name }) => (
          <label key={verdict} className="ec-vopt">
            <input
              className="ec-sr"
              type="radio"
              name={groupName}
              value={verdict}
              aria-label={`${abbreviation} — ${name}`}
              checked={value === verdict}
              onChange={() => onChange(verdict)}
            />
            <Verdict verdict={verdict} />
            <span className="ec-vopt__name">{name}</span>
            <Icon name="check" />
          </label>
        ))}
      </div>
    </fieldset>
  )
}
