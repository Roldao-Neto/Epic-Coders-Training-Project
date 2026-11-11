const kpiGridStyle = { gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 12 }

export type Kpi = { label: string; value: string }

export function KpiGrid({ kpis }: { kpis: Kpi[] }) {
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
