/** Wraps `fn` so that only the first call runs; later calls are ignored. */
export function createOnce(fn: () => void): () => void {
  let called = false
  return () => {
    if (called) return
    called = true
    fn()
  }
}
