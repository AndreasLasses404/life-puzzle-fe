import '@testing-library/jest-dom/vitest'
import { toast } from 'sonner'
import { afterAll, afterEach, beforeAll } from 'vitest'
import { server } from './msw/server'

// jsdom has no matchMedia; report "no match" (phone layout) unless a test overrides it.
if (!window.matchMedia) {
  window.matchMedia = (query: string): MediaQueryList =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => false,
    }) as MediaQueryList
}

// jsdom has no ResizeObserver; Radix (e.g. Checkbox) needs one to exist.
if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

// vaul's drag handling calls pointer capture, which jsdom does not implement.
Element.prototype.setPointerCapture ??= () => undefined
Element.prototype.releasePointerCapture ??= () => undefined
Element.prototype.hasPointerCapture ??= () => false

// Radix Select scrolls the highlighted option into view, which jsdom does not implement.
Element.prototype.scrollIntoView ??= () => undefined

// vaul injects keyframe animations and Radix waits for an animationend jsdom never fires,
// so a closed drawer would stay mounted. Disable them for tests.
const noAnimations = document.createElement('style')
noAnimations.textContent = '[data-vaul-drawer], [data-vaul-overlay] { animation: none !important; }'
document.head.append(noAnimations)

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterEach(() => {
  server.resetHandlers()
  // sonner replays still-active toasts to every new Toaster: don't let them leak into the next test.
  toast.dismiss()
})
afterAll(() => server.close())
