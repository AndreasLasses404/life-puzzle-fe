import { renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  EDGE_PX,
  SCROLL_START_PX,
  ghostTransform,
  usePointerDragEffects,
  type Point,
} from './dragSupport'

describe('ghostTransform', () => {
  it('hangs the copy from the pointer, at least 8px inside the viewport', () => {
    expect(ghostTransform(300, 120)).toBe('translate(max(8px, calc(300px - 100%)), 120px)')
  })
})

describe('usePointerDragEffects auto-scroll', () => {
  let frames: FrameRequestCallback[] = []
  const runFrame = () => {
    const due = frames
    frames = []
    due.forEach((callback) => callback(0))
  }

  beforeEach(() => {
    frames = []
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) =>
      frames.push(callback),
    )
    vi.stubGlobal('cancelAnimationFrame', () => {
      frames = []
    })
    window.scrollBy = vi.fn() as unknown as typeof window.scrollBy
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('waits for the pointer to move 8px from the pick-up point, then scrolls at the edge', () => {
    const bottom = window.innerHeight
    const pointer = { current: { x: 50, y: bottom - EDGE_PX / 2 } as Point }
    const onScrolled = vi.fn()
    renderHook(() =>
      usePointerDragEffects({
        active: true,
        pointer,
        scroller: { current: null },
        onCancel: vi.fn(),
        onScrolled,
      }),
    )
    runFrame()
    runFrame()
    expect(window.scrollBy).not.toHaveBeenCalled()
    pointer.current = { x: 50, y: bottom - EDGE_PX / 2 - (SCROLL_START_PX - 1) }
    runFrame()
    expect(window.scrollBy).not.toHaveBeenCalled()
    pointer.current = { x: 50, y: bottom - EDGE_PX / 2 + SCROLL_START_PX }
    runFrame()
    expect(window.scrollBy).toHaveBeenCalledTimes(1)
    expect(onScrolled).toHaveBeenCalledTimes(1)
    // Once it has moved, it keeps scrolling while the pointer rests at the edge.
    runFrame()
    expect(window.scrollBy).toHaveBeenCalledTimes(2)
  })
})
