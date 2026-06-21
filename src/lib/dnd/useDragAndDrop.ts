import { onMounted, onUnmounted, ref, type Ref } from "vue"
import { unrefElement, type MaybeComputedElementRef } from "@vueuse/core"
import { closestZone, insertionIndex } from "./geometry"
import { edgeVelocity } from "./autoscroll"
import type { Axis, DragState, DropEvent, Point, Rect } from "./types"

const THRESHOLD = 5
const SCROLL_EDGE = 48
const SCROLL_MAX = 14

const raf = (cb: FrameRequestCallback): number =>
	typeof requestAnimationFrame !== "undefined"
		? requestAnimationFrame(cb)
		: (setTimeout(() => cb(0), 16) as unknown as number)
const caf = (id: number): void =>
	typeof cancelAnimationFrame !== "undefined" ? cancelAnimationFrame(id) : clearTimeout(id)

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
		return [...z.el.querySelectorAll<HTMLElement>("[data-dnd-item]")]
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
			if (axis === "x" && v.x) node.scrollLeft += v.x
			if (axis === "y" && v.y) node.scrollTop += v.y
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
					// Stop the browser from selecting text under the pointer mid-drag.
					document.body.style.userSelect = "none"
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
				window.removeEventListener("pointermove", move as EventListener)
				window.removeEventListener("pointerup", up as EventListener)
				window.removeEventListener("pointercancel", cancel as EventListener)
				window.removeEventListener("keydown", key as EventListener)
				document.body.style.userSelect = ""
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
					window.removeEventListener("click", suppressClick, true)
				}
				window.addEventListener("click", suppressClick, true)
				setTimeout(() => window.removeEventListener("click", suppressClick, true), 0)
			}

			const up = () => finish(true)
			const cancel = () => finish(false)
			const key = (ev: KeyboardEvent) => {
				if (ev.key === "Escape") finish(false)
			}

			window.addEventListener("pointermove", move as EventListener)
			window.addEventListener("pointerup", up as EventListener)
			window.addEventListener("pointercancel", cancel as EventListener)
			window.addEventListener("keydown", key as EventListener)
		}

		onMounted(() => {
			const node = unrefElement(el) as HTMLElement | null | undefined
			if (!node) return
			node.setAttribute("data-dnd-item", "")
			node.addEventListener("pointerdown", onDown as EventListener)
		})
		onUnmounted(() => {
			const node = unrefElement(el) as HTMLElement | null | undefined
			node?.removeEventListener("pointerdown", onDown as EventListener)
		})
	}

	function useDropZone(el: MaybeComputedElementRef, opts: { zoneId: string; axis?: Axis }) {
		onMounted(() => {
			const node = unrefElement(el) as HTMLElement | null | undefined
			if (!node) return
			node.setAttribute("data-dnd-zone", opts.zoneId)
			zones.set(opts.zoneId, { el: node, axis: opts.axis ?? "y" })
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
