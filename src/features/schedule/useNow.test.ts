import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useNow } from './useNow'

describe('useNow', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 9, 10, 0, 0))
  })
  afterEach(() => vi.useRealTimers())

  it('starts at the current time', () => {
    const { result } = renderHook(() => useNow())
    expect(result.current.getTime()).toBe(new Date(2026, 11, 9, 10, 0, 0).getTime())
  })

  it('refreshes at least once a minute', () => {
    const { result } = renderHook(() => useNow())
    act(() => {
      vi.advanceTimersByTime(60_000)
    })
    expect(result.current.getTime()).toBe(new Date(2026, 11, 9, 10, 1, 0).getTime())
  })

  it('stops refreshing when unmounted', () => {
    const { unmount } = renderHook(() => useNow())
    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })
})
