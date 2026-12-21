interface PageHeaderProps {
  title: string
  description?: string
  /** Controls that apply to the whole tool. */
  children?: React.ReactNode
}

export function PageHeader({ title, description, children }: PageHeaderProps) {
  return (
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-8 gap-y-3 px-4 py-3 md:px-6 md:py-4">
      {/* On phones the app header right above already shows the tool name. */}
      <div className="sr-only sm:not-sr-only sm:flex-1 sm:basis-56">
        <h1 className="text-base font-semibold text-ink">{title}</h1>
        {description && <p className="text-ink-muted">{description}</p>}
      </div>
      {children}
    </div>
  )
}
