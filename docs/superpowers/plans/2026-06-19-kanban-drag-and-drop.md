# Kanban Drag-and-Drop Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let users drag issues to reorder them within a list and move them between lists, powered by a hand-built, domain-agnostic Pointer Events drag-and-drop library with thorough test coverage.

**Architecture:** A generic DnD library under `src/lib/dnd/` tracks a single pointer drag, renders nothing itself, hit-tests registered drop zones, and reports one `onDrop` event with an opaque payload and a computed `{ fromZone, toZone, toIndex }`. All spatial math (zone hit-testing, insertion index, auto-scroll velocity) lives in pure functions so it is unit-testable without a DOM (jsdom has no layout — `getBoundingClientRect()` returns zeros). The kanban feature consumes it: `KanbanBoard` owns/provides the context, renders the floating ghost, and maps `onDrop` to a new `useBoard.moveIssue`; `KanbanList` is a drop zone that renders a placeholder gap; `IssueCard` is a draggable.

**Tech Stack:** Vue 3 `<script setup lang="ts">`, TypeScript, Vitest + jsdom (globals on), `@testing-library/vue`, `@vueuse/core` (`unrefElement`), Tailwind v4, shadcn-vue.

## Global Constraints

- No external drag-and-drop dependency — the library is hand-built on Pointer Events.
- Test files use the `.spec.ts` suffix, colocated with sources; Vitest globals are enabled (no per-file `import` of `describe/it/expect` is required, but existing files import them explicitly — match that).
- Path alias `@/` maps to `src/`.
- **Git policy: NO COMMITS** (project standing decision). Skip every "Commit" step below unless the user explicitly asks to commit. The existing suite (21 tests) must stay green.
- Draggable units are **issues only** — no list reordering, no keyboard moves, no persistence (YAGNI).
- In scope: edge auto-scroll, drop into empty lists, Escape-to-cancel.

**Refinement vs the design spec:** The spec described a "same-list index shift" in `moveIssue`. This plan instead computes the insertion index over **source-excluded** rects (the dragged card is removed from both the rendered list and the hit-test set during the drag), so the index is already in post-removal coordinates and `moveIssue` inserts at it directly with no ±1 shift. Same observable behavior, simpler and less error-prone.

---

### Task 1: DnD types + pure geometry

**Files:**
- Create: `src/lib/dnd/types.ts`
- Create: `src/lib/dnd/geometry.ts`
- Test: `src/lib/dnd/geometry.spec.ts`

**Interfaces:**
- Consumes: nothing.
- Produces:
  - `Rect`, `Point`, `Axis`, `DropTarget`, `DragState<T>`, `DropEvent<T>` types.
  - `insertionIndex(pointerY: number, itemRects: Rect[]): number`
  - `closestZone(pointer: Point, zones: { zoneId: string; rect: Rect }[]): string | null`

- [ ] **Step 1: Write the types file**

Create `src/lib/dnd/types.ts`:

```ts
export interface Rect {
  top: number
  left: number
  right: number
  bottom: number
  width: number
  height: number
}

export interface Point {
  x: number
  y: number
}

export type Axis = 'x' | 'y'

export interface DropTarget {
  zoneId: string
  index: number
}

export interface DragState<T> {
  payload: T
  fromZone: string
  pointer: Point
  /** Offset from the dragged element's top-left to the pointer at grab time. */
  grab: Point
  size: { width: number; height: number }
  target: DropTarget | null
}

export interface DropEvent<T> {
  payload: T
  fromZone: string
  toZone: string
  toIndex: number
}
```

- [ ] **Step 2: Write the failing geometry test**

Create `src/lib/dnd/geometry.spec.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { insertionIndex, closestZone } from './geometry'
import type { Rect } from './types'

const rect = (top: number, height: number, left = 0, width = 100): Rect => ({
  top,
  height,
  left,
  width,
  right: left + width,
  bottom: top + height,
})

describe('insertionIndex', () => {
  it('returns 0 for an empty zone', () => {
    expect(insertionIndex(123, [])).toBe(0)
  })

  it('returns 0 when the pointer is above the first card midpoint', () => {
    const items = [rect(0, 100), rect(100, 100)] // midpoints 50, 150
    expect(insertionIndex(10, items)).toBe(0)
  })

  it('returns 1 when the pointer is past the first midpoint but before the second', () => {
    const items = [rect(0, 100), rect(100, 100)]
    expect(insertionIndex(60, items)).toBe(1)
  })

  it('returns length when the pointer is below the last midpoint', () => {
    const items = [rect(0, 100), rect(100, 100)]
    expect(insertionIndex(160, items)).toBe(2)
  })

  it('treats exactly the midpoint as before that card', () => {
    const items = [rect(0, 100)] // midpoint 50
    expect(insertionIndex(50, items)).toBe(0)
  })
})

describe('closestZone', () => {
  const zones = [
    { zoneId: 'A', rect: rect(0, 100, 0, 100) },
    { zoneId: 'B', rect: rect(0, 100, 200, 100) },
  ]

  it('returns null when there are no zones', () => {
    expect(closestZone({ x: 5, y: 5 }, [])).toBeNull()
  })

  it('returns the zone the pointer is inside', () => {
    expect(closestZone({ x: 250, y: 50 }, zones)).toBe('B')
  })

  it('returns the nearest zone by center when the pointer is in a gap', () => {
    expect(closestZone({ x: 140, y: 50 }, zones)).toBe('A')
  })
})
```

- [ ] **Step 3: Run the test to verify it fails**

Run: `npx vitest run src/lib/dnd/geometry.spec.ts`
Expected: FAIL — cannot resolve `./geometry`.

- [ ] **Step 4: Implement geometry**

Create `src/lib/dnd/geometry.ts`:

```ts
import type { Point, Rect } from './types'

/** Number of cards whose vertical midpoint sits above `pointerY`. Range 0..n. */
export function insertionIndex(pointerY: number, itemRects: Rect[]): number {
  return itemRects.filter((r) => r.top + r.height / 2 < pointerY).length
}

/**
 * The zone under the pointer, or the nearest zone by center distance when the
 * pointer is outside all of them. Null only when there are no zones.
 */
export function closestZone(
  pointer: Point,
  zones: { zoneId: string; rect: Rect }[],
): string | null {
  if (zones.length === 0) return null

  const inside = zones.find(
    (z) =>
      pointer.x >= z.rect.left &&
      pointer.x <= z.rect.right &&
      pointer.y >= z.rect.top &&
      pointer.y <= z.rect.bottom,
  )
  if (inside) return inside.zoneId

  let bestId = zones[0].zoneId
  let bestDist = Infinity
  for (const z of zones) {
    const cx = (z.rect.left + z.rect.right) / 2
    const cy = (z.rect.top + z.rect.bottom) / 2
    const d = (pointer.x - cx) ** 2 + (pointer.y - cy) ** 2
    if (d < bestDist) {
      bestDist = d
      bestId = z.zoneId
    }
  }
  return bestId
}
```

- [ ] **Step 5: Run the test to verify it passes**

Run: `npx vitest run src/lib/dnd/geometry.spec.ts`
Expected: PASS (8 tests).

- [ ] **Step 6: Commit** *(skip — NO COMMITS policy)*

---

### Task 2: Pure auto-scroll velocity

**Files:**
- Create: `src/lib/dnd/autoscroll.ts`
- Test: `src/lib/dnd/autoscroll.spec.ts`

**Interfaces:**
- Consumes: `Rect`, `Point`, `Axis` from `./types`.
- Produces: `edgeVelocity(pointer: Point, rect: Rect, threshold: number, max: number): Point`

- [ ] **Step 1: Write the failing test**

Create `src/lib/dnd/autoscroll.spec.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { edgeVelocity } from './autoscroll'
import type { Rect } from './types'

const box: Rect = { top: 0, left: 0, right: 200, bottom: 200, width: 200, height: 200 }

describe('edgeVelocity', () => {
  it('is zero in the dead center', () => {
    expect(edgeVelocity({ x: 100, y: 100 }, box, 50, 10)).toEqual({ x: 0, y: 0 })
  })

  it('scrolls up (negative y) at the top edge, at max magnitude', () => {
    expect(edgeVelocity({ x: 100, y: 0 }, box, 50, 10)).toEqual({ x: 0, y: -10 })
  })

  it('scrolls down (positive y) at the bottom edge', () => {
    expect(edgeVelocity({ x: 100, y: 200 }, box, 50, 10)).toEqual({ x: 0, y: 10 })
  })

  it('ramps proportionally inside the threshold band', () => {
    // 25px from the top, threshold 50 -> half strength, scrolling up
    expect(edgeVelocity({ x: 100, y: 25 }, box, 50, 10)).toEqual({ x: 0, y: -5 })
  })

  it('scrolls right (positive x) at the right edge', () => {
    expect(edgeVelocity({ x: 200, y: 100 }, box, 50, 10)).toEqual({ x: 10, y: 0 })
  })

  it('never exceeds max magnitude', () => {
    const v = edgeVelocity({ x: 0, y: 0 }, box, 50, 10)
    expect(Math.abs(v.x)).toBeLessThanOrEqual(10)
    expect(Math.abs(v.y)).toBeLessThanOrEqual(10)
  })

  it('is zero when the pointer is outside the rect (so siblings do not scroll)', () => {
    expect(edgeVelocity({ x: 400, y: 10 }, box, 50, 10)).toEqual({ x: 0, y: 0 })
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/lib/dnd/autoscroll.spec.ts`
Expected: FAIL — cannot resolve `./autoscroll`.

- [ ] **Step 3: Implement autoscroll**

Create `src/lib/dnd/autoscroll.ts`:

```ts
import type { Point, Rect } from './types'

/** Linear ramp: full strength at the edge (dist 0), zero outside [0, threshold). */
function ramp(dist: number, threshold: number, max: number): number {
  if (dist < 0 || dist >= threshold) return 0
  return max * (1 - dist / threshold)
}

/**
 * Scroll velocity (px/frame) for a pointer near the edges of `rect`.
 * Zero unless the pointer is inside `rect`; ramps to `max` at each edge with the
 * sign pointing outward. Gating on containment matters because sibling lists
 * share a row (same top/bottom) — without it, a pointer near the board's top
 * edge would scroll every list, not just the one under the cursor.
 */
export function edgeVelocity(
  pointer: Point,
  rect: Rect,
  threshold: number,
  max: number,
): Point {
  const inside =
    pointer.x >= rect.left &&
    pointer.x <= rect.right &&
    pointer.y >= rect.top &&
    pointer.y <= rect.bottom
  if (!inside) return { x: 0, y: 0 }
  const up = ramp(pointer.y - rect.top, threshold, max)
  const down = ramp(rect.bottom - pointer.y, threshold, max)
  const left = ramp(pointer.x - rect.left, threshold, max)
  const right = ramp(rect.right - pointer.x, threshold, max)
  return { x: right - left, y: down - up }
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run src/lib/dnd/autoscroll.spec.ts`
Expected: PASS (7 tests).

- [ ] **Step 5: Commit** *(skip — NO COMMITS policy)*

---

### Task 3: `useBoard.moveIssue`

**Files:**
- Modify: `src/composables/useBoard.ts` (add `moveIssue` to `BoardApi` and the implementation/return)
- Test: `src/composables/useBoard.spec.ts` (append cases)

**Interfaces:**
- Consumes: existing `useBoard()` / `BoardApi`.
- Produces: `moveIssue(fromListId: string, issueId: string, toListId: string, toIndex: number): void` on `BoardApi`. Semantics: remove the issue from its source list, then insert it into the target list at `toIndex` (clamped to `[0, targetLength]`) **in the post-removal array**. No-op on unknown list/issue ids.

- [ ] **Step 1: Write the failing tests**

Append to `src/composables/useBoard.spec.ts` (inside the existing `describe('useBoard', ...)` block, before its closing `})`):

```ts
  it('moveIssue moves an issue to another list at the given index', () => {
    const board = useBoard()
    const backlog = board.lists[0]
    const done = board.lists[2] // empty
    const issue = backlog.issues[0]
    board.moveIssue(backlog.id, issue.id, done.id, 0)
    expect(backlog.issues.find((i) => i.id === issue.id)).toBeUndefined()
    expect(done.issues[0]?.id).toBe(issue.id)
  })

  it('moveIssue reorders within the same list (post-removal index)', () => {
    const board = useBoard()
    const backlog = board.lists[0] // [first, second]
    const first = backlog.issues[0]
    const second = backlog.issues[1]
    // Move `first` to the end: after removal the array is [second], insert at index 1.
    board.moveIssue(backlog.id, first.id, backlog.id, 1)
    expect(backlog.issues.map((i) => i.id)).toEqual([second.id, first.id])
  })

  it('moveIssue clamps an out-of-range index', () => {
    const board = useBoard()
    const backlog = board.lists[0]
    const done = board.lists[2]
    const issue = backlog.issues[0]
    board.moveIssue(backlog.id, issue.id, done.id, 99)
    expect(done.issues.at(-1)?.id).toBe(issue.id)
  })

  it('moveIssue is a no-op on unknown ids', () => {
    const board = useBoard()
    const backlog = board.lists[0]
    const before = backlog.issues.map((i) => i.id)
    board.moveIssue('nope', 'nope', backlog.id, 0)
    board.moveIssue(backlog.id, 'nope', backlog.id, 0)
    board.moveIssue(backlog.id, backlog.issues[0].id, 'nope', 0)
    expect(backlog.issues.map((i) => i.id)).toEqual(before)
  })
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/composables/useBoard.spec.ts`
Expected: FAIL — `board.moveIssue is not a function`.

- [ ] **Step 3: Add `moveIssue` to the interface**

In `src/composables/useBoard.ts`, add to the `BoardApi` interface (after `deleteIssue`):

```ts
  deleteIssue(listId: string, issueId: string): void
  moveIssue(fromListId: string, issueId: string, toListId: string, toIndex: number): void
}
```

- [ ] **Step 4: Implement `moveIssue`**

In `src/composables/useBoard.ts`, add this function after `deleteIssue` (before the `return {`):

```ts
  function moveIssue(
    fromListId: string,
    issueId: string,
    toListId: string,
    toIndex: number,
  ): void {
    const from = findList(fromListId)
    if (!from) return
    const fromIndex = from.issues.findIndex((i) => i.id === issueId)
    if (fromIndex === -1) return
    const to = findList(toListId)
    if (!to) return
    const [issue] = from.issues.splice(fromIndex, 1)
    const index = Math.max(0, Math.min(toIndex, to.issues.length))
    to.issues.splice(index, 0, issue)
  }
```

- [ ] **Step 5: Export it**

In the `return { ... }` of `useBoard`, add `moveIssue` (after `deleteIssue,`):

```ts
    deleteIssue,
    moveIssue,
  }
```

- [ ] **Step 6: Run the tests to verify they pass**

Run: `npx vitest run src/composables/useBoard.spec.ts`
Expected: PASS (original 8 + 4 new = 12).

- [ ] **Step 7: Commit** *(skip — NO COMMITS policy)*

---

### Task 4: The DnD library — `createDragAndDrop` + injection key

**Files:**
- Create: `src/lib/dnd/useDragAndDrop.ts`
- Create: `src/lib/dnd/index.ts`
- Create: `src/composables/dndKey.ts`
- Test: `src/lib/dnd/useDragAndDrop.spec.ts`

**Interfaces:**
- Consumes: `geometry.ts`, `autoscroll.ts`, `./types`, `unrefElement` from `@vueuse/core`.
- Produces:
  - `createDragAndDrop<T>(): DragAndDrop<T>` where `DragAndDrop<T>` has:
    - `state: Ref<DragState<T> | null>`
    - `useDraggable(el, opts: { payload: T; zoneId: string; disabled?: Ref<boolean> }): void`
    - `useDropZone(el, opts: { zoneId: string; axis?: Axis }): void`
    - `useAutoScroll(el, axis: Axis): void`
    - `onDrop(cb: (e: DropEvent<T>) => void): void`
  - `el` params are `MaybeComputedElementRef` (a ref to an `HTMLElement` or a component instance — resolved with `unrefElement`).
  - `dndKey: InjectionKey<DragAndDrop<Issue>>` and `injectDnd(): DragAndDrop<Issue> | null` in `src/composables/dndKey.ts`.

- [ ] **Step 1: Write the failing test**

Create `src/lib/dnd/useDragAndDrop.spec.ts`:

```ts
import { describe, it, expect, beforeEach } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import { render } from '@testing-library/vue'
import { createDragAndDrop } from './useDragAndDrop'
import type { DropEvent, Rect } from './types'

const asDomRect = (r: Rect): DOMRect => ({ ...r, x: r.left, y: r.top, toJSON: () => r }) as DOMRect
const stub = (el: Element | null, r: Rect) => {
  if (el) (el as HTMLElement).getBoundingClientRect = () => asDomRect(r)
}
const pointer = (type: string, x: number, y: number) =>
  new MouseEvent(type, { clientX: x, clientY: y, button: 0, bubbles: true })

// Zone A on the left (0..100), zone B on the right (200..300), one card in A.
function mountHarness() {
  const dnd = createDragAndDrop<string>()
  const drops: DropEvent<string>[] = []
  dnd.onDrop((e) => drops.push(e))

  const zoneA = ref<HTMLElement | null>(null)
  const zoneB = ref<HTMLElement | null>(null)
  const card = ref<HTMLElement | null>(null)

  const Harness = defineComponent({
    setup() {
      dnd.useDropZone(zoneA, { zoneId: 'A' })
      dnd.useDropZone(zoneB, { zoneId: 'B' })
      dnd.useDraggable(card, { payload: 'card-1', zoneId: 'A' })
      return () =>
        h('div', [
          h('div', { ref: zoneA }, [h('div', { ref: card }, 'card')]),
          h('div', { ref: zoneB }),
        ])
    },
  })

  render(Harness)
  stub(zoneA.value, { top: 0, left: 0, right: 100, bottom: 100, width: 100, height: 100 })
  stub(zoneB.value, { top: 0, left: 200, right: 300, bottom: 100, width: 100, height: 100 })
  stub(card.value, { top: 0, left: 0, right: 100, bottom: 40, width: 100, height: 40 })
  return { dnd, drops, card }
}

describe('createDragAndDrop', () => {
  beforeEach(() => {
    // jsdom may lack rAF; provide a no-op so the autoscroll loop never throws.
    if (typeof globalThis.requestAnimationFrame === 'undefined') {
      globalThis.requestAnimationFrame = (() => 0) as unknown as typeof requestAnimationFrame
      globalThis.cancelAnimationFrame = (() => {}) as unknown as typeof cancelAnimationFrame
    }
  })

  it('does not start a drag below the movement threshold (a click)', () => {
    const { dnd, drops, card } = mountHarness()
    card.value!.dispatchEvent(pointer('pointerdown', 50, 50))
    window.dispatchEvent(pointer('pointermove', 52, 51)) // < 5px
    window.dispatchEvent(pointer('pointerup', 52, 51))
    expect(dnd.state.value).toBeNull()
    expect(drops).toHaveLength(0)
  })

  it('drags a card into another zone and fires onDrop once', () => {
    const { dnd, drops, card } = mountHarness()
    card.value!.dispatchEvent(pointer('pointerdown', 50, 50))
    window.dispatchEvent(pointer('pointermove', 250, 50)) // into zone B
    expect(dnd.state.value?.target).toEqual({ zoneId: 'B', index: 0 })
    window.dispatchEvent(pointer('pointerup', 250, 50))
    expect(drops).toEqual([
      { payload: 'card-1', fromZone: 'A', toZone: 'B', toIndex: 0 },
    ])
    expect(dnd.state.value).toBeNull()
  })

  it('cancels on Escape without firing onDrop', () => {
    const { dnd, drops, card } = mountHarness()
    card.value!.dispatchEvent(pointer('pointerdown', 50, 50))
    window.dispatchEvent(pointer('pointermove', 250, 50))
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    expect(dnd.state.value).toBeNull()
    expect(drops).toHaveLength(0)
  })

  it('suppresses the click that the browser fires after a real drag', () => {
    const { card } = mountHarness()
    card.value!.dispatchEvent(pointer('pointerdown', 50, 50))
    window.dispatchEvent(pointer('pointermove', 250, 50))
    window.dispatchEvent(pointer('pointerup', 250, 50))
    const click = new MouseEvent('click', { bubbles: true, cancelable: true })
    card.value!.dispatchEvent(click)
    expect(click.defaultPrevented).toBe(true)
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/lib/dnd/useDragAndDrop.spec.ts`
Expected: FAIL — cannot resolve `./useDragAndDrop`.

- [ ] **Step 3: Implement the library**

Create `src/lib/dnd/useDragAndDrop.ts`:

```ts
import { onMounted, onUnmounted, ref, type Ref } from 'vue'
import { unrefElement, type MaybeComputedElementRef } from '@vueuse/core'
import { closestZone, insertionIndex } from './geometry'
import { edgeVelocity } from './autoscroll'
import type { Axis, DragState, DropEvent, Point, Rect } from './types'

const THRESHOLD = 5
const SCROLL_EDGE = 48
const SCROLL_MAX = 14

const raf = (cb: FrameRequestCallback): number =>
  typeof requestAnimationFrame !== 'undefined'
    ? requestAnimationFrame(cb)
    : (setTimeout(() => cb(0), 16) as unknown as number)
const caf = (id: number): void =>
  typeof cancelAnimationFrame !== 'undefined' ? cancelAnimationFrame(id) : clearTimeout(id)

function toRect(el: Element): Rect {
  const r = el.getBoundingClientRect()
  return { top: r.top, left: r.left, right: r.right, bottom: r.bottom, width: r.width, height: r.height }
}

export interface DragAndDrop<T> {
  state: Ref<DragState<T> | null>
  useDraggable: (
    el: MaybeComputedElementRef,
    opts: { payload: T; zoneId: string; disabled?: Ref<boolean> },
  ) => void
  useDropZone: (el: MaybeComputedElementRef, opts: { zoneId: string; axis?: Axis }) => void
  useAutoScroll: (el: MaybeComputedElementRef, axis: Axis) => void
  onDrop: (cb: (e: DropEvent<T>) => void) => void
}

export function createDragAndDrop<T>(): DragAndDrop<T> {
  const state = ref<DragState<T> | null>(null) as Ref<DragState<T> | null>
  const zones = new Map<string, { el: HTMLElement; axis: Axis }>()
  const scrollers: { el: MaybeComputedElementRef; axis: Axis }[] = []
  const dropCbs: ((e: DropEvent<T>) => void)[] = []

  let sourceEl: HTMLElement | null = null
  let rafId = 0

  function zoneRects() {
    return [...zones.entries()].map(([zoneId, z]) => ({ zoneId, rect: toRect(z.el) }))
  }

  function itemRects(zoneId: string): Rect[] {
    const z = zones.get(zoneId)
    if (!z) return []
    return [...z.el.querySelectorAll<HTMLElement>('[data-dnd-item]')]
      .filter((el) => el !== sourceEl)
      .map(toRect)
  }

  function updateTarget(p: Point) {
    const s = state.value
    if (!s) return
    const zoneId = closestZone(p, zoneRects())
    s.target = zoneId ? { zoneId, index: insertionIndex(p.y, itemRects(zoneId)) } : null
  }

  function tick() {
    const s = state.value
    if (!s) return
    for (const { el, axis } of scrollers) {
      const node = unrefElement(el) as HTMLElement | null | undefined
      if (!node) continue
      const v = edgeVelocity(s.pointer, toRect(node), SCROLL_EDGE, SCROLL_MAX)
      if (axis === 'x' && v.x) node.scrollLeft += v.x
      if (axis === 'y' && v.y) node.scrollTop += v.y
    }
    rafId = raf(tick)
  }

  function onDrop(cb: (e: DropEvent<T>) => void) {
    dropCbs.push(cb)
  }

  function useDraggable(
    el: MaybeComputedElementRef,
    opts: { payload: T; zoneId: string; disabled?: Ref<boolean> },
  ) {
    function onDown(e: MouseEvent) {
      if (e.button !== 0 || opts.disabled?.value) return
      const node = unrefElement(el) as HTMLElement | null | undefined
      if (!node) return

      const start = { x: e.clientX, y: e.clientY }
      const rect = toRect(node)
      let active = false

      const move = (ev: MouseEvent) => {
        const p = { x: ev.clientX, y: ev.clientY }
        if (!active) {
          if (Math.hypot(p.x - start.x, p.y - start.y) < THRESHOLD) return
          active = true
          sourceEl = node
          state.value = {
            payload: opts.payload,
            fromZone: opts.zoneId,
            pointer: p,
            grab: { x: start.x - rect.left, y: start.y - rect.top },
            size: { width: rect.width, height: rect.height },
            target: null,
          }
          rafId = raf(tick)
        }
        if (state.value) {
          state.value.pointer = p
          updateTarget(p)
        }
      }

      const finish = (drop: boolean) => {
        window.removeEventListener('pointermove', move as EventListener)
        window.removeEventListener('pointerup', up as EventListener)
        window.removeEventListener('pointercancel', cancel as EventListener)
        window.removeEventListener('keydown', key as EventListener)
        if (!active) return
        const s = state.value
        if (drop && s && s.target) {
          const out: DropEvent<T> = {
            payload: s.payload,
            fromZone: s.fromZone,
            toZone: s.target.zoneId,
            toIndex: s.target.index,
          }
          dropCbs.forEach((cb) => cb(out))
        }
        sourceEl = null
        state.value = null
        caf(rafId)
        // Swallow the click the browser fires right after a real drag, so the
        // pointerup does not also trigger the card's @click (edit dialog).
        const suppressClick = (ce: Event) => {
          ce.stopPropagation()
          ce.preventDefault()
          window.removeEventListener('click', suppressClick, true)
        }
        window.addEventListener('click', suppressClick, true)
        setTimeout(() => window.removeEventListener('click', suppressClick, true), 0)
      }

      const up = () => finish(true)
      const cancel = () => finish(false)
      const key = (ev: KeyboardEvent) => {
        if (ev.key === 'Escape') finish(false)
      }

      window.addEventListener('pointermove', move as EventListener)
      window.addEventListener('pointerup', up as EventListener)
      window.addEventListener('pointercancel', cancel as EventListener)
      window.addEventListener('keydown', key as EventListener)
    }

    onMounted(() => {
      const node = unrefElement(el) as HTMLElement | null | undefined
      if (!node) return
      node.setAttribute('data-dnd-item', '')
      node.addEventListener('pointerdown', onDown as EventListener)
    })
    onUnmounted(() => {
      const node = unrefElement(el) as HTMLElement | null | undefined
      node?.removeEventListener('pointerdown', onDown as EventListener)
    })
  }

  function useDropZone(el: MaybeComputedElementRef, opts: { zoneId: string; axis?: Axis }) {
    onMounted(() => {
      const node = unrefElement(el) as HTMLElement | null | undefined
      if (!node) return
      node.setAttribute('data-dnd-zone', opts.zoneId)
      zones.set(opts.zoneId, { el: node, axis: opts.axis ?? 'y' })
    })
    onUnmounted(() => zones.delete(opts.zoneId))
  }

  function useAutoScroll(el: MaybeComputedElementRef, axis: Axis) {
    const entry = { el, axis }
    onMounted(() => scrollers.push(entry))
    onUnmounted(() => {
      const i = scrollers.indexOf(entry)
      if (i >= 0) scrollers.splice(i, 1)
    })
  }

  return { state, useDraggable, useDropZone, useAutoScroll, onDrop }
}
```

Create `src/lib/dnd/index.ts`:

```ts
export { createDragAndDrop, type DragAndDrop } from './useDragAndDrop'
export * from './types'
```

- [ ] **Step 4: Create the injection key**

Create `src/composables/dndKey.ts`:

```ts
import { inject, type InjectionKey } from 'vue'
import type { DragAndDrop } from '@/lib/dnd'
import type { Issue } from '@/types/board'

export const dndKey: InjectionKey<DragAndDrop<Issue>> = Symbol('dnd')

/** Returns the board DnD context, or null when no provider is present. */
export function injectDnd(): DragAndDrop<Issue> | null {
  return inject(dndKey, null)
}
```

- [ ] **Step 5: Run the test to verify it passes**

Run: `npx vitest run src/lib/dnd/useDragAndDrop.spec.ts`
Expected: PASS (4 tests).

- [ ] **Step 6: Typecheck**

Run: `npx vue-tsc -b`
Expected: no errors.

- [ ] **Step 7: Commit** *(skip — NO COMMITS policy)*

---

### Task 5: Make `IssueCard` draggable

**Files:**
- Modify: `src/components/IssueCard.vue`
- Modify: `src/components/KanbanList.vue` (pass `:list-id` and `@keydown` already present)
- Test: `src/components/IssueCard.spec.ts`

**Interfaces:**
- Consumes: `injectDnd()` from `@/composables/dndKey`; the card resolves its DOM node via a template ref on `<Card>`.
- Produces: `IssueCard` now requires a `listId: string` prop and accepts an optional `ghost?: boolean` prop. When not a ghost and a DnD context is provided, the card registers as a draggable (`payload: issue`, `zoneId: listId`).

- [ ] **Step 1: Write the failing test**

Replace `src/components/IssueCard.spec.ts` with:

```ts
import { describe, it, expect, vi } from 'vitest'
import { defineComponent, h, provide } from 'vue'
import { render, screen } from '@testing-library/vue'
import IssueCard from './IssueCard.vue'
import { createDragAndDrop } from '@/lib/dnd'
import { dndKey } from '@/composables/dndKey'
import type { Issue } from '@/types/board'

const issue: Issue = {
  id: 'i1',
  title: 'First task',
  description: 'Some details',
  labels: [],
  priority: 'high',
}

function renderCard(withDnd: boolean) {
  const dnd = createDragAndDrop<Issue>()
  const onClick = vi.fn()
  const Wrapper = defineComponent({
    setup() {
      if (withDnd) provide(dndKey, dnd)
      return () => h(IssueCard, { issue, listId: 'l1', onClick })
    },
  })
  render(Wrapper)
  return { dnd, onClick }
}

describe('IssueCard', () => {
  it('renders the issue title and priority', () => {
    renderCard(false)
    expect(screen.getByText('First task')).toBeTruthy()
    expect(screen.getByText(/high/i)).toBeTruthy()
  })

  it('starts a drag once the pointer passes the threshold', async () => {
    const { dnd } = renderCard(true)
    const card = screen.getByText('First task').closest('[data-dnd-item]') as HTMLElement
    expect(card).toBeTruthy()
    card.getBoundingClientRect = () =>
      ({ top: 0, left: 0, right: 100, bottom: 40, width: 100, height: 40, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect
    card.dispatchEvent(new MouseEvent('pointerdown', { clientX: 10, clientY: 10, button: 0, bubbles: true }))
    window.dispatchEvent(new MouseEvent('pointermove', { clientX: 40, clientY: 40, bubbles: true }))
    expect(dnd.state.value?.payload.id).toBe('i1')
    window.dispatchEvent(new MouseEvent('pointerup', { clientX: 40, clientY: 40, bubbles: true }))
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/components/IssueCard.spec.ts`
Expected: FAIL — `IssueCard` has no `listId` prop / no `data-dnd-item`.

- [ ] **Step 3: Update `IssueCard.vue`**

Replace the `<script setup>` block of `src/components/IssueCard.vue` with:

```ts
<script setup lang="ts">
import { ref } from 'vue'
import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import type { Issue, Priority } from '@/types/board'
import { injectDnd } from '@/composables/dndKey'

const props = defineProps<{ issue: Issue; listId: string; ghost?: boolean }>()

const priorityVariant: Record<Priority, 'secondary' | 'default' | 'destructive'> = {
  low: 'secondary',
  medium: 'default',
  high: 'destructive',
}

const cardRef = ref<InstanceType<typeof Card> | null>(null)
const dnd = props.ghost ? null : injectDnd()
if (dnd) {
  dnd.useDraggable(cardRef, { payload: props.issue, zoneId: props.listId })
}
</script>
```

Then change the opening `<Card` tag in the template to add the ref and a grab cursor while dragging is possible:

```html
  <Card
    ref="cardRef"
    class="cursor-grab space-y-2 p-3 transition-colors hover:bg-accent active:cursor-grabbing"
    role="button"
    tabindex="0"
  >
```

(Leave the rest of the template — title, description, badges — unchanged.)

- [ ] **Step 4: Pass `list-id` from `KanbanList`**

In `src/components/KanbanList.vue`, update the `<IssueCard>` usage to pass the list id:

```html
        <IssueCard
          v-for="issue in list.issues"
          :key="issue.id"
          :issue="issue"
          :list-id="list.id"
          @click="openEdit(issue)"
          @keydown.enter.prevent="openEdit(issue)"
          @keydown.space.prevent="openEdit(issue)"
        />
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `npx vitest run src/components/IssueCard.spec.ts src/components/KanbanList.spec.ts`
Expected: PASS (IssueCard 2 + KanbanList 2). The KanbanList suite still passes because it provides `boardKey` and no `dndKey` (so cards simply aren't draggable there).

- [ ] **Step 6: Commit** *(skip — NO COMMITS policy)*

---

### Task 6: Make `KanbanList` a drop zone with a placeholder

**Files:**
- Modify: `src/components/KanbanList.vue`
- Test: `src/components/KanbanList.spec.ts` (append cases)

**Interfaces:**
- Consumes: `injectDnd()`; `useDropZone` and `useAutoScroll` from the injected context; `DragState` via the context's `state`.
- Produces: the list's issue container registers as a drop zone (`zoneId: list.id`) and a vertical auto-scroll target; the dragged source issue is hidden from this list while it is the active drag source; a placeholder spacer renders at `state.target.index` when the active target zone is this list.

- [ ] **Step 1: Write the failing tests**

Append to `src/components/KanbanList.spec.ts`. First extend the imports at the top:

```ts
import { createDragAndDrop } from '@/lib/dnd'
import { dndKey } from '@/composables/dndKey'
import type { Issue } from '@/types/board'
```

Add a second render helper and new cases (place the helper above `describe`, the `it`s inside the existing `describe` block):

```ts
function renderListWithDnd(list: List) {
  const dnd = createDragAndDrop<Issue>()
  const Wrapper = defineComponent({
    setup() {
      provide(boardKey, useBoard())
      provide(dndKey, dnd)
      return () => h(KanbanList, { list })
    },
  })
  render(Wrapper)
  return { dnd }
}
```

```ts
  it('renders a placeholder at the target index for this zone', async () => {
    const list: List = {
      id: 'l1',
      title: 'To Do',
      issues: [
        { id: 'a', title: 'Card A', description: '', labels: [], priority: 'low' },
        { id: 'b', title: 'Card B', description: '', labels: [], priority: 'low' },
      ],
    }
    const { dnd } = renderListWithDnd(list)
    dnd.state.value = {
      payload: { id: 'x', title: 'Dragged', description: '', labels: [], priority: 'low' },
      fromZone: 'other',
      pointer: { x: 0, y: 0 },
      grab: { x: 0, y: 0 },
      size: { width: 100, height: 40 },
      target: { zoneId: 'l1', index: 1 },
    }
    await nextTick()
    expect(document.querySelectorAll('[data-dnd-placeholder]')).toHaveLength(1)
  })

  it('hides the dragged source card from its own list', async () => {
    const list: List = {
      id: 'l1',
      title: 'To Do',
      issues: [{ id: 'a', title: 'Card A', description: '', labels: [], priority: 'low' }],
    }
    const { dnd } = renderListWithDnd(list)
    dnd.state.value = {
      payload: { id: 'a', title: 'Card A', description: '', labels: [], priority: 'low' },
      fromZone: 'l1',
      pointer: { x: 0, y: 0 },
      grab: { x: 0, y: 0 },
      size: { width: 100, height: 40 },
      target: { zoneId: 'l1', index: 0 },
    }
    await nextTick()
    expect(screen.queryByText('Card A')).toBeNull()
  })
```

Also add `nextTick` to the `vue` import and `defineComponent, h, provide` are already imported in this file.

```ts
import { defineComponent, h, provide, nextTick } from 'vue'
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/components/KanbanList.spec.ts`
Expected: FAIL — no `[data-dnd-placeholder]`, and the source card is still rendered.

- [ ] **Step 3: Update `KanbanList.vue` script**

In `src/components/KanbanList.vue`, add to the imports:

```ts
import { computed, ref } from 'vue'
import { injectDnd } from '@/composables/dndKey'
```

(Replace the existing `import { ref } from 'vue'` line with the `computed, ref` version.)

After `const board = useBoardApi()`, add the DnD wiring:

```ts
const dnd = injectDnd()
const bodyRef = ref<HTMLElement | null>(null)
if (dnd) {
  dnd.useDropZone(bodyRef, { zoneId: props.list.id, axis: 'y' })
  dnd.useAutoScroll(bodyRef, 'y')
}

const draggingId = computed(() => {
  const s = dnd?.state.value
  return s && s.fromZone === props.list.id ? s.payload.id : null
})

const visibleIssues = computed(() =>
  props.list.issues.filter((i) => i.id !== draggingId.value),
)

const placeholderHeight = computed(() => dnd?.state.value?.size.height ?? 0)

function isPlaceholderAt(index: number): boolean {
  const t = dnd?.state.value?.target
  return !!t && t.zoneId === props.list.id && t.index === index
}
```

- [ ] **Step 4: Update `KanbanList.vue` template (issue container)**

Replace the issue-container block (the `<div class="min-h-0 flex-1 overflow-y-auto px-3">` … through its closing `</div>`) with:

```html
    <div ref="bodyRef" class="min-h-0 flex-1 overflow-y-auto px-3">
      <div class="flex flex-col gap-2 pb-2">
        <p v-if="visibleIssues.length === 0" class="py-6 text-center text-xs text-muted-foreground">
          No issues yet
        </p>
        <template v-for="(issue, i) in visibleIssues" :key="issue.id">
          <div
            v-if="isPlaceholderAt(i)"
            data-dnd-placeholder
            class="rounded-lg border-2 border-dashed border-muted-foreground/30"
            :style="{ height: placeholderHeight + 'px' }"
          />
          <IssueCard
            :issue="issue"
            :list-id="list.id"
            @click="openEdit(issue)"
            @keydown.enter.prevent="openEdit(issue)"
            @keydown.space.prevent="openEdit(issue)"
          />
        </template>
        <div
          v-if="isPlaceholderAt(visibleIssues.length)"
          data-dnd-placeholder
          class="rounded-lg border-2 border-dashed border-muted-foreground/30"
          :style="{ height: placeholderHeight + 'px' }"
        />
      </div>
    </div>
```

(The previous `v-for` over `list.issues` is replaced by the `visibleIssues` template above. The header, footer, `IssueDialog`, and `AlertDialog` are unchanged.)

- [ ] **Step 5: Run the tests to verify they pass**

Run: `npx vitest run src/components/KanbanList.spec.ts`
Expected: PASS (original 2 + 2 new = 4).

- [ ] **Step 6: Commit** *(skip — NO COMMITS policy)*

---

### Task 7: Wire the board — provide context, ghost, `onDrop`, horizontal auto-scroll + end-to-end test

**Files:**
- Modify: `src/components/KanbanBoard.vue`
- Test: `src/components/KanbanBoard.spec.ts` (append an integration case)

**Interfaces:**
- Consumes: `createDragAndDrop<Issue>()`, `dndKey`, `useBoardApi().moveIssue`, `IssueCard` (ghost mode), `unrefElement`.
- Produces: the board provides the DnD context to all descendants; a drop calls `board.moveIssue(fromZone, payload.id, toZone, toIndex)`; a floating ghost follows the pointer during a drag; the board's horizontal `ScrollArea` viewport is a horizontal auto-scroll target.

- [ ] **Step 1: Write the failing integration test**

Append to `src/components/KanbanBoard.spec.ts`. Extend imports:

```ts
import { nextTick } from 'vue'
```

Add the case inside the existing `describe('KanbanBoard', ...)` block:

```ts
  it('moves an issue from one list to another via drag and drop', async () => {
    renderBoard()
    await nextTick()

    // The first Backlog card and the In Progress / Done zones.
    const card = screen.getByText('Set up project repository').closest('[data-dnd-item]') as HTMLElement
    const zones = Array.from(document.querySelectorAll('[data-dnd-zone]')) as HTMLElement[]
    expect(zones).toHaveLength(3)
    const target = zones[2] // Done (empty)

    const dom = (
      el: HTMLElement,
      r: { top: number; left: number; right: number; bottom: number },
    ) => {
      el.getBoundingClientRect = () =>
        ({
          ...r,
          width: r.right - r.left,
          height: r.bottom - r.top,
          x: r.left,
          y: r.top,
          toJSON: () => ({}),
        }) as DOMRect
    }
    dom(card, { top: 0, left: 0, right: 200, bottom: 40 })
    zones.forEach((z, i) => dom(z, { top: 0, left: i * 300, right: i * 300 + 280, bottom: 600 }))

    const ev = (type: string, x: number, y: number) =>
      new MouseEvent(type, { clientX: x, clientY: y, button: 0, bubbles: true })

    card.dispatchEvent(ev('pointerdown', 50, 20))
    window.dispatchEvent(ev('pointermove', 660, 20)) // over Done (left 600..880)
    window.dispatchEvent(ev('pointerup', 660, 20))
    await nextTick()

    // Done is the third column; the card now lives there.
    expect(target.querySelector('[data-dnd-item]')).toBeTruthy()
    expect(target.textContent).toContain('Set up project repository')
  })
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/components/KanbanBoard.spec.ts`
Expected: FAIL — no `[data-dnd-zone]` provider wired (or the move does not happen) because `KanbanBoard` does not yet provide a DnD context.

- [ ] **Step 3: Update `KanbanBoard.vue` script**

In `src/components/KanbanBoard.vue`, extend the imports:

```ts
import { computed, nextTick, onMounted, provide, ref } from 'vue'
import { createDragAndDrop } from '@/lib/dnd'
import { dndKey } from '@/composables/dndKey'
import IssueCard from './IssueCard.vue'
import type { Issue } from '@/types/board'
```

(Keep the existing imports for `Plus`, `ScrollArea`, `ScrollBar`, `Button`, `Input`, `KanbanList`, `useBoardApi`. Merge the `vue` import line so `nextTick`, `ref`, `computed`, `onMounted`, `provide` are all imported once.)

After `const board = useBoardApi()`, add:

```ts
const dnd = createDragAndDrop<Issue>()
dnd.onDrop((e) => board.moveIssue(e.fromZone, e.payload.id, e.toZone, e.toIndex))
provide(dndKey, dnd)

const viewportRef = ref<HTMLElement | null>(null)
onMounted(() => {
  viewportRef.value = document.querySelector('.board-scroll [data-slot="scroll-area-viewport"]')
})
dnd.useAutoScroll(viewportRef, 'x')

const ghostStyle = computed(() => {
  const s = dnd.state.value
  if (!s) return {}
  return {
    left: `${s.pointer.x - s.grab.x}px`,
    top: `${s.pointer.y - s.grab.y}px`,
    width: `${s.size.width}px`,
  }
})
```

- [ ] **Step 4: Update `KanbanBoard.vue` template**

Render the ghost via a teleport. The `<ScrollArea ...>` opening tag is unchanged (it already carries `class="board-scroll ..."`, which `onMounted` queries to find the scroll viewport).

Immediately before the closing `</ScrollArea>` (after `<ScrollBar orientation="horizontal" />`), add the ghost teleport:

```html
    <ScrollBar orientation="horizontal" />
    <Teleport to="body">
      <div
        v-if="dnd.state.value"
        class="pointer-events-none fixed z-50 rotate-3 opacity-90 shadow-xl"
        :style="ghostStyle"
      >
        <IssueCard :issue="dnd.state.value.payload" :list-id="dnd.state.value.fromZone" ghost />
      </div>
    </Teleport>
```

(`Teleport` is a Vue built-in — no import needed.)

- [ ] **Step 5: Run the integration test to verify it passes**

Run: `npx vitest run src/components/KanbanBoard.spec.ts`
Expected: PASS (original 2 + 1 new = 3).

- [ ] **Step 6: Run the full suite**

Run: `npm run test`
Expected: all suites green — original 21 plus the new geometry (8), autoscroll (7), moveIssue (4), useDragAndDrop (4), IssueCard (+1), KanbanList (+2), KanbanBoard (+1) = 48 total.

- [ ] **Step 7: Typecheck and build**

Run: `npx vue-tsc -b`
Expected: no errors.

- [ ] **Step 8: Commit** *(skip — NO COMMITS policy)*

---

## Manual Verification (after Task 7)

Use the running preview (`kanban-preview`, port 5180) to confirm in-browser:
- Drag an issue within a list → placeholder gap follows the pointer; on drop the card lands where the gap was.
- Drag an issue to a different list, including an empty one → it moves.
- Press Escape mid-drag → the card snaps back, no move.
- Drag toward the top/bottom of a long list and the left/right edges of the board → it auto-scrolls.
- A plain click on a card still opens the edit dialog (drag threshold not crossed).

## Out of Scope (YAGNI)

- Dragging/reordering whole lists; keyboard-driven moves; drag persistence; multi-card drag.

## Known Limitation: touch input

Pointer Events make the library *mechanically* touch-capable (it listens for
`pointer*`, not `mouse*`), and `pointercancel` is handled so an interrupted
touch drag resets cleanly. However, the cards do **not** set
`touch-action: none`, so on a touch device a vertical swipe that begins on a
card scrolls the list rather than starting a drag — touch drag is therefore
not guaranteed. Forcing reliable touch drag would require `touch-action: none`
on every card, which trades away swipe-to-scroll on the card area (cards fill
most of a list). This plan keeps the mouse/trackpad experience first and
treats robust touch drag as a follow-up decision, not a silent default.
