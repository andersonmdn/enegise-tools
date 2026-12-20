export function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="rounded border border-line bg-surface px-1.5 font-sans text-xs text-ink-muted">
      {children}
    </kbd>
  )
}
