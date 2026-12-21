interface PanelHeaderProps {
  label: string
  children?: React.ReactNode
}

export function PanelHeader({ label, children }: PanelHeaderProps) {
  return (
    <div className="flex h-12 shrink-0 items-center justify-between gap-3 border-b px-4 coarse:h-14 md:px-6">
      <h2 className="truncate font-medium text-ink">{label}</h2>
      <div className="flex items-center gap-2">{children}</div>
    </div>
  )
}
