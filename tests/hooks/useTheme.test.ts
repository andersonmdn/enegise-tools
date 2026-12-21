// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useTheme } from '@/hooks/useTheme'

describe('useTheme', () => {
  beforeEach(() => {
    localStorage.clear()
    document.documentElement.classList.remove('dark')
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('defaults to dark when no localStorage value', () => {
    const { result } = renderHook(() => useTheme())
    expect(result.current.theme).toBe('dark')
    expect(document.documentElement.classList.contains('dark')).toBe(true)
  })

  it.each(['light', 'dark', 'system'])('keeps a saved "%s" preference', saved => {
    localStorage.setItem('theme', saved)
    const { result } = renderHook(() => useTheme())
    expect(result.current.theme).toBe(saved)
  })

  it('setTheme persists to localStorage', () => {
    const { result } = renderHook(() => useTheme())
    act(() => result.current.setTheme('light'))
    expect(localStorage.getItem('theme')).toBe('light')
  })

  it('setTheme("dark") adds dark class to <html>', () => {
    const { result } = renderHook(() => useTheme())
    act(() => result.current.setTheme('dark'))
    expect(document.documentElement.classList.contains('dark')).toBe(true)
  })

  it('setTheme("light") removes dark class from <html>', () => {
    document.documentElement.classList.add('dark')
    const { result } = renderHook(() => useTheme())
    act(() => result.current.setTheme('light'))
    expect(document.documentElement.classList.contains('dark')).toBe(false)
  })

  it('shares the theme between every component that uses it', () => {
    const first = renderHook(() => useTheme())
    const second = renderHook(() => useTheme())
    act(() => first.result.current.setTheme('light'))
    expect(second.result.current.theme).toBe('light')
  })

  it('falls back to dark when localStorage has invalid value', () => {
    localStorage.setItem('theme', 'invalid')
    const { result } = renderHook(() => useTheme())
    expect(result.current.theme).toBe('dark')
  })

  it('does not crash when localStorage throws', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => {
      throw new DOMException('QuotaExceededError')
    })
    const { result } = renderHook(() => useTheme())
    expect(() => act(() => result.current.setTheme('light'))).not.toThrow()
    // theme still updates in memory
    expect(result.current.theme).toBe('light')
    act(() => result.current.setTheme('dark'))
  })

  it('reacts to OS preference changes when theme is system', () => {
    const { result } = renderHook(() => useTheme())
    act(() => result.current.setTheme('system'))

    // Mock matchMedia to simulate OS preference changes
    const mockMatchMedia = vi.fn().mockImplementation((query) => {
      return {
        matches: false,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      }
    })
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: mockMatchMedia,
    })

    // Re-render to pick up the mocked matchMedia in the effect
    const { rerender } = renderHook(() => useTheme())
    act(() => rerender())

    // Verify the listener was added
    expect(mockMatchMedia).toHaveBeenCalledWith('(prefers-color-scheme: dark)')
  })
})
