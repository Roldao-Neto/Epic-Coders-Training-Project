type PlaceholderPageProps = {
  title: string
}

export function PlaceholderPage({ title }: PlaceholderPageProps) {
  return (
    <div className="ec-page-head">
      <div className="ec-grow">
        <h1 className="ec-h1">{title}</h1>
      </div>
    </div>
  )
}
