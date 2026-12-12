/**
 * The slot a pointer at `y` is over: the number of elements whose midpoint lies above it. The
 * midpoints are those of the elements as laid out right now, so the gap that opens at the current
 * slot moves everything below it and gives the choice a hysteresis of the gap's height: the slot
 * does not flicker back and forth while the neighbours slide.
 */
export function slotAt(midpoints: readonly number[], y: number): number {
  return midpoints.filter((mid) => mid < y).length
}
