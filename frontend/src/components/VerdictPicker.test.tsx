import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import type { Verdict } from '@/api/types'
import { VerdictPicker } from '@/components/VerdictPicker'

const verdictNames = [
  'AC — Accepted',
  'WA — Wrong Answer',
  'TLE — Time Limit',
  'MLE — Memory Limit',
  'RE — Runtime Error',
  'CE — Compilation Error',
  'ILE — Idleness Limit Exceeded',
  'SV — Security Violation',
]

function ControlledPicker({ onChange }: { onChange?: (verdict: Verdict) => void }) {
  const [value, setValue] = useState<Verdict | null>(null)
  return (
    <VerdictPicker
      value={value}
      onChange={(verdict) => {
        setValue(verdict)
        onChange?.(verdict)
      }}
    />
  )
}

test('eight radios named by the verdict in order, inside the legend group, none checked', () => {
  render(<ControlledPicker />)

  const group = screen.getByRole('group', { name: 'Veredicto da sua submissão' })
  expect(group.tagName).toBe('FIELDSET')
  const radios = screen.getAllByRole('radio')
  expect(radios).toHaveLength(8)
  verdictNames.forEach((name, index) => expect(radios[index]).toBe(screen.getByRole('radio', { name })))
  for (const radio of radios) expect(radio).not.toBeChecked()
})

test('every option shows the badge, the official name and the check icon', () => {
  render(<ControlledPicker />)

  const option = screen.getByRole('radio', { name: 'TLE — Time Limit' }).closest('label')
  expect(option).toHaveClass('ec-vopt')
  expect(option?.querySelector('.ec-verdict.ec-v-tle')).not.toBeNull()
  expect(option?.querySelector('.ec-vopt__name')).toHaveTextContent('Time Limit')
  expect(option?.querySelectorAll('svg.ec-icon')).toHaveLength(2)
})

test('radios share one group name, so native arrow keys move between them', () => {
  render(<ControlledPicker />)

  const groupNames = new Set(screen.getAllByRole('radio').map((radio) => radio.getAttribute('name')))
  expect(groupNames.size).toBe(1)
  expect([...groupNames][0]).not.toBe('')
})

test('changing the selection checks the new verdict and reports its value', () => {
  const onChange = vi.fn()
  render(<ControlledPicker onChange={onChange} />)

  fireEvent.click(screen.getByRole('radio', { name: 'AC — Accepted' }))
  const wrongAnswer = screen.getByRole('radio', { name: 'WA — Wrong Answer' })
  fireEvent.click(wrongAnswer)

  expect(onChange).toHaveBeenNthCalledWith(1, 'Accepted')
  expect(onChange).toHaveBeenNthCalledWith(2, 'WrongAnswer')
  expect(wrongAnswer).toBeChecked()
  expect(screen.getByRole('radio', { name: 'AC — Accepted' })).not.toBeChecked()
})

test('disabled disables every option', () => {
  render(<VerdictPicker value="Accepted" onChange={() => {}} disabled />)

  for (const radio of screen.getAllByRole('radio')) expect(radio).toBeDisabled()
  expect(screen.getByRole('radio', { name: 'AC — Accepted' })).toBeChecked()
})
