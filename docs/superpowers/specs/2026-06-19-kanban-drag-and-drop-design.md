# Kanban Drag-and-Drop — Design Spec

**Date:** 2026-06-19
**Status:** Approved (pending written-spec review)

## Goal

Let users drag issues to reorder them within a list and move them between
lists, powered by a **home-grown, domain-agnostic drag-and-drop library**
(no external packages), with appropriate test coverage.

## Decisions (from brainstorming)

| Decision | Choice |
| --- | --- |
| Mechanism | **Pointer Events** (unifies mouse + touch) |
| Visuals | **Floating ghost clone + placeholder gap** (Trello-like) |
| Draggable units | **Issues only** — not whole lists, no keyboard reordering (YAGNI) |
| In scope | Edge **auto-scroll**, **drop into empty lists**, **Escape-to-cancel** |
| Library shape | **Context + composables** (`createDragAndDrop()` factory) |

## Architecture

A generic pointer-based DnD library lives under `src/lib/dnd/`. It knows
nothing about issues or lists — it tracks a drag, renders a ghost, hit-tests
registered drop zones, and reports a single `onDrop` event with an opaque
payload and a computed target `{ fromZone, toZone, toIndex }`. All spatial
math (zone hit-testing, insertion index, auto-scroll velocity) is isolated in
**pure functions** so it is unit-testable without a DOM (jsdom has no layout
engine — `getBoundingClientRect()` returns zeros).

The kanban feature consumes the library: `KanbanBoard` owns the context and
provides it; `KanbanList` registers as a drop zone and renders the
placeholder; `IssueCard` registers as a draggable. The only data mutation is
a new `useBoard.moveIssue()`.

## File Structure

```
src/lib/dnd/
  types.ts          # DragState, DropTarget, Rect, Axis, etc.
  geometry.ts       # PURE: closestZone(), insertionIndex()
  autoscroll.ts     # PURE: edgeVelocity()
  useDragAndDrop.ts # createDragAndDrop(): context factory + composables
  index.ts          # re-exports

src/composables/
  useBoard.ts       # + moveIssue()
  dndKey.ts         # injection key for the DnD context (mirrors boardKey)

src/components/
  KanbanBoard.vue   # owns context, onDrop -> moveIssue, renders ghost, h-autoscroll target
  KanbanList.vue    # useDropZone, renders placeholder, v-autoscroll target
  IssueCard.vue     # useDraggable
```

## Library Public API

```ts
// types.ts
export interface Rect { top: number; left: number; right: number; bottom: number; width: number; height: number }
export type Axis = 'x' | 'y'

export interface DragState<T> {
  payload: T
  fromZone: string
  pointer: { x: number; y: number }
  grab: { x: number; y: number }             // pointer offset within the card at grab time
  size: { width: number; height: number }    // origin card size, for ghost + placeholder
  target: { zoneId: string; index: number } | null
}

export interface DropEvent<T> {
  payload: T
  fromZone: string
  toZone: string
  toIndex: number
}

// useDragAndDrop.ts
// `el` params accept a ref to an HTMLElement or a component instance
// (resolved with @vueuse/core's unrefElement) — typed MaybeComputedElementRef.
export interface DragAndDrop<T> {
  state: Ref<DragState<T> | null>             // null when idle; treat as read-only
  useDraggable: (
    el: MaybeComputedElementRef,
    opts: { payload: T; zoneId: string; disabled?: Ref<boolean> },
  ) => void
  useDropZone: (
    el: MaybeComputedElementRef,
    opts: { zoneId: string; axis?: Axis },
  ) => void
  useAutoScroll: (el: MaybeComputedElementRef, axis: Axis) => void
  onDrop: (cb: (e: DropEvent<T>) => void) => void
}

export function createDragAndDrop<T>(): DragAndDrop<T>
```

### Behavior

- **`useDraggable`** attaches `pointerdown`. A drag activates only after the
  pointer moves past a **threshold (~5px)** — sub-threshold interactions
  remain clicks/taps, so opening the edit dialog still works. On activation:
  capture origin rect (ghost/placeholder size), set `state`, and attach window
  `pointermove`/`pointerup`/`pointercancel` + `keydown` (Escape). On
  `pointerup` over a valid target, fire `onDrop` once. Escape or
  `pointercancel` clears `state` with **no** `onDrop`. After a *real* drag the
  library swallows the browser's trailing `click` (capture-phase, one-shot) so
  `pointerup` doesn't also fire the card's `@click` (which would reopen the
  edit dialog). Respects `disabled`.
- **`useDropZone`** registers the element in the context zone registry
  (keyed by `zoneId`) so `pointermove` can hit-test live rects. Unregisters
  on unmount.
- **`onDrop`** — the single integration seam. The library mutates nothing.

### Pure modules

```ts
// geometry.ts
export function closestZone(
  pointer: { x: number; y: number },
  zones: { zoneId: string; rect: Rect }[],
): string | null            // zone under pointer, else nearest by center distance, else null when none

export function insertionIndex(
  pointerY: number,
  itemRects: Rect[],         // rects of cards currently in the target zone, in order
): number                    // 0..itemRects.length

// autoscroll.ts
export function edgeVelocity(
  pointer: { x: number; y: number },
  rect: Rect,
  threshold: number,         // px from edge where scrolling begins
  max: number,               // max px/frame
): { x: number; y: number }  // 0 in dead zone; ramps toward edge; sign per edge; clamped to max
```

The context runs a `requestAnimationFrame` loop during an active drag,
applying `edgeVelocity` to each element registered via `useAutoScroll` (the
board viewport on `x`, each list body on `y`). The loop is guarded so it
degrades to a no-op where `requestAnimationFrame` is unavailable.

## Domain Wiring

### `useBoard.moveIssue`

```ts
moveIssue(fromListId: string, issueId: string, toListId: string, toIndex: number): void
```

- Find source list + issue; no-op on unknown list/issue ids.
- Remove the issue from its source list, **then** insert it into the target
  list at `toIndex` clamped to `[0, target.issues.length]` (the post-removal
  length).
- `toIndex` is expected in **post-removal** coordinates: the library computes
  the insertion index over a hit-test set that excludes the dragged card (the
  source is also hidden from its own list during the drag), so the index it
  reports already accounts for the removal. No ±1 same-list shift is needed.
- Added to `BoardApi` interface.

### Components

- **`KanbanBoard.vue`** — `const dnd = createDragAndDrop<Issue>()`;
  `dnd.onDrop(e => board.moveIssue(e.fromZone, e.payload.id, e.toZone, e.toIndex))`;
  `provide(dndKey, dnd)`. Renders the ghost via `<Teleport to="body">`
  positioned from `state.pointer` (offset by grab point), sized from
  `state.size`. The board `ScrollArea` viewport is the horizontal
  auto-scroll target.
- **`KanbanList.vue`** — `useDropZone(bodyRef, { zoneId: list.id, axis: 'y' })`
  on the existing `min-h-0 flex-1 overflow-y-auto` issue container (also the
  vertical auto-scroll target). Renders a placeholder spacer (height =
  `state.size.height`) at `state.target.index` when `state.target.zoneId`
  is this list. Passes `list.id` to each `IssueCard`. Empty lists are valid
  drop targets.
- **`IssueCard.vue`** — accepts a `listId` prop (and an optional `ghost` prop
  used by the board's floating clone, which skips drag registration);
  `useDraggable(cardRef, { payload: issue, zoneId: listId })`. While a card is
  the active drag source, `KanbanList` removes it from its own render (the
  floating ghost represents it). Existing click/keydown edit behavior is
  preserved via the drag threshold plus the post-drag click suppression.

## Data Flow (one drag)

`pointerdown` on card → threshold crossed → context sets `state` (board ghost
appears, source list hides the source card) → `pointermove`: `closestZone` +
`insertionIndex` (over source-excluded rects) set `state.target`,
`edgeVelocity` drives the rAF auto-scroll loop → target list renders
placeholder at the index → `pointerup` → `onDrop` → `moveIssue` mutates
reactive board → Vue re-renders, ghost/placeholder torn down, trailing click
suppressed. `Escape` / `pointercancel` abort before drop with no mutation.

## Testing Strategy

jsdom has no layout, so spatial logic is pure and rect-driven; DOM tests stub
`getBoundingClientRect`.

**Tier 1 — Pure unit tests:**
- `geometry.insertionIndex` — above first → 0; between cards → correct gap;
  below last → length; empty → 0; midpoint boundaries.
- `geometry.closestZone` — inside a zone; in a gap → nearest; outside all → null.
- `autoscroll.edgeVelocity` — 0 in center; ramps near edge; sign per edge;
  clamped to max; 0 when the pointer is outside the rect (so sibling lists in
  the same row don't all scroll).
- `useBoard.moveIssue` — cross-list move; same-list reorder (post-removal
  insertion); drop into empty list; clamping/no-op on bad ids + out-of-range.

**Tier 2 — Composable state machine (`useDragAndDrop`):** stub rects on
registered elements; dispatch synthetic `pointerdown → pointermove → pointerup`:
- sub-threshold move + up fires **no** `onDrop` (clicks still work);
- full drag sets/clears `state` and fires `onDrop` exactly once with correct
  `{ payload, fromZone, toZone, toIndex }`;
- Escape mid-drag clears `state`, fires **no** `onDrop`;
- the trailing `click` after a real drag is suppressed (`defaultPrevented`).

**Tier 3 — One component integration test:** mount the board (stub child
rects), simulate a card drag from one list to another, assert the issue moves
to the target list after re-render. Existing 21 tests stay green.

Test files mirror sources with the project's `.spec.ts` suffix:
`src/lib/dnd/geometry.spec.ts`, `src/lib/dnd/autoscroll.spec.ts`,
`src/lib/dnd/useDragAndDrop.spec.ts`, `moveIssue` cases appended to the
`useBoard` suite, and a `KanbanBoard` drag integration test. TDD per task.

## Out of Scope (YAGNI)

- Dragging/reordering whole lists.
- Keyboard-driven issue moves.
- Drag persistence (board state is in-memory only).
- Multi-select / multi-card drag.
- Guaranteed touch drag. Pointer Events make the library mechanically
  touch-capable and `pointercancel` is handled, but cards do not set
  `touch-action: none`, so a vertical swipe starting on a card scrolls the
  list instead of dragging. Forcing reliable touch drag would trade away
  swipe-to-scroll on the card area; this is a deliberate follow-up decision,
  not a silent default. Mouse/trackpad is the first-class path.

## Constraints

- No external drag-and-drop dependency — the library is hand-built.
- Vue 3 `<script setup lang="ts">`, Tailwind v4, shadcn-vue, Vitest + jsdom.
- **Git policy: NO COMMITS** (project standing decision) unless explicitly asked.
