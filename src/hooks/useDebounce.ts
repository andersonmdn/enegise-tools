import { useState, useEffect } from 'react'

/**
 * Returns `value` after it has been stable for `delay` ms.
 * When `flushKey` changes, the current value is returned immediately.
 */
export function useDebounce<T>(value: T, delay: number, flushKey?: string): T {
  const [debounced, setDebounced] = useState(value)
  const [lastFlushKey, setLastFlushKey] = useState(flushKey)

  if (flushKey !== lastFlushKey) {
    setLastFlushKey(flushKey)
    setDebounced(value)
  }

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])

  return debounced
}
