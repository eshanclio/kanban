import { describe, it, expect, beforeEach } from "vitest"
import { defineComponent, h, ref } from "vue"
import { render } from "@testing-library/vue"
import { createDragAndDrop } from "./useDragAndDrop"
import type { DropEvent, Rect } from "./types"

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
			dnd.useDropZone(zoneA, { zoneId: "A" })
			dnd.useDropZone(zoneB, { zoneId: "B" })
			dnd.useDraggable(card, { payload: "card-1", zoneId: "A" })
			return () =>
				h("div", [
					h("div", { ref: zoneA }, [h("div", { ref: card }, "card")]),
					h("div", { ref: zoneB }),
				])
		},
	})

	render(Harness)
	stub(zoneA.value, { top: 0, left: 0, right: 100, bottom: 100, width: 100, height: 100 })
	stub(zoneB.value, { top: 0, left: 200, right: 300, bottom: 100, width: 100, height: 100 })
	stub(card.value, { top: 0, left: 0, right: 100, bottom: 40, width: 100, height: 40 })
	return { dnd, drops, card }
}

describe("createDragAndDrop", () => {
	beforeEach(() => {
		// jsdom may lack rAF; provide a no-op so the autoscroll loop never throws.
		if (typeof globalThis.requestAnimationFrame === "undefined") {
			globalThis.requestAnimationFrame = (() => 0) as unknown as typeof requestAnimationFrame
			globalThis.cancelAnimationFrame = (() => {}) as unknown as typeof cancelAnimationFrame
		}
	})

	it("does not start a drag below the movement threshold (a click)", () => {
		const { dnd, drops, card } = mountHarness()
		card.value!.dispatchEvent(pointer("pointerdown", 50, 50))
		window.dispatchEvent(pointer("pointermove", 52, 51)) // < 5px
		window.dispatchEvent(pointer("pointerup", 52, 51))
		expect(dnd.state.value).toBeNull()
		expect(drops).toHaveLength(0)
	})

	it("drags a card into another zone and fires onDrop once", () => {
		const { dnd, drops, card } = mountHarness()
		card.value!.dispatchEvent(pointer("pointerdown", 50, 50))
		window.dispatchEvent(pointer("pointermove", 250, 50)) // into zone B
		expect(dnd.state.value?.target).toEqual({ zoneId: "B", index: 0 })
		window.dispatchEvent(pointer("pointerup", 250, 50))
		expect(drops).toEqual([
			{ payload: "card-1", fromZone: "A", toZone: "B", toIndex: 0 },
		])
		expect(dnd.state.value).toBeNull()
	})

	it("cancels on Escape without firing onDrop", () => {
		const { dnd, drops, card } = mountHarness()
		card.value!.dispatchEvent(pointer("pointerdown", 50, 50))
		window.dispatchEvent(pointer("pointermove", 250, 50))
		window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))
		expect(dnd.state.value).toBeNull()
		expect(drops).toHaveLength(0)
	})

	it("suppresses the click that the browser fires after a real drag", () => {
		const { card } = mountHarness()
		card.value!.dispatchEvent(pointer("pointerdown", 50, 50))
		window.dispatchEvent(pointer("pointermove", 250, 50))
		window.dispatchEvent(pointer("pointerup", 250, 50))
		const click = new MouseEvent("click", { bubbles: true, cancelable: true })
		card.value!.dispatchEvent(click)
		expect(click.defaultPrevented).toBe(true)
	})
})
