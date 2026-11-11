import * as RadixTabs from '@radix-ui/react-tabs'
import type { ReactNode } from 'react'

const tabListStyle = { marginBottom: 16 }

export type TabItem = {
  value: string
  label: string
  count?: number
  content: ReactNode
}

type TabsProps = {
  label: string
  items: TabItem[]
  defaultValue?: string
}

export function Tabs({ label, items, defaultValue = items[0]?.value }: TabsProps) {
  return (
    <RadixTabs.Root defaultValue={defaultValue}>
      <RadixTabs.List className="ec-tabs" aria-label={label} style={tabListStyle}>
        {items.map((item) => (
          <RadixTabs.Trigger key={item.value} className="ec-tab" value={item.value}>
            {item.label}
            {item.count !== undefined && <> <span className="ec-count">{item.count}</span></>}
          </RadixTabs.Trigger>
        ))}
      </RadixTabs.List>
      {items.map((item) => (
        <RadixTabs.Content key={item.value} value={item.value}>
          {item.content}
        </RadixTabs.Content>
      ))}
    </RadixTabs.Root>
  )
}
