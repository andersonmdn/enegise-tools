// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useDebounce } from '@/hooks/useDebounce'

describe('useDebounce', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('returns the initial value', () => {
    const { result } = renderHook(() => useDebounce('abc', 300))
    expect(result.current).toBe('abc')
  })

  it('updates only after the delay', () => {
    const { result, rerender } = renderHook(
      ({ value }) => useDebounce(value, 300),
      { initialProps: { value: 'a' } },
    )
    rerender({ value: 'b' })
    expect(result.current).toBe('a')

    act(() => vi.advanceTimersByTime(299))
    expect(result.current).toBe('a')

    act(() => vi.advanceTimersByTime(1))
    expect(result.current).toBe('b')
  })

  it('yields only the last value on rapid changes', () => {
    const { result, rerender } = renderHook(
      ({ value }) => useDebounce(value, 300),
      { initialProps: { value: 'a' } },
    )
    rerender({ value: 'b' })
    act(() => vi.advanceTimersByTime(100))
    rerender({ value: 'c' })
    act(() => vi.advanceTimersByTime(100))
    rerender({ value: 'd' })
    act(() => vi.advanceTimersByTime(299))
    expect(result.current).toBe('a')

    act(() => vi.advanceTimersByTime(1))
    expect(result.current).toBe('d')
  })

  it('returns the current value immediately when the flush key changes', () => {
    const { result, rerender } = renderHook(
      ({ value, key }) => useDebounce(value, 300, key),
      { initialProps: { value: 'a', key: 'x' } },
    )
    rerender({ value: 'b', key: 'x' })
    expect(result.current).toBe('a')
    rerender({ value: 'b', key: 'y' })
    expect(result.current).toBe('b')
  })
})
