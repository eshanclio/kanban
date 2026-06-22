import { describe, it, expect } from "vitest"
import { defineComponent, h, nextTick, provide } from "vue"
import { render, screen, fireEvent } from "@testing-library/vue"
import KanbanBoard from "./KanbanBoard.vue"
import { boardKey } from "@/components/custom/kanban/boardKey"
import { useBoard } from "@/components/custom/kanban/useBoard"
import { createSeedLists, LABEL_PALETTE } from "@/data/seed"

function renderBoard() {
	const Wrapper = defineComponent({
		setup() {
			provide(boardKey, useBoard(createSeedLists(), LABEL_PALETTE))
			return () => h(KanbanBoard)
		},
	})
	return render(Wrapper)
}

describe("KanbanBoard", () => {
	it("renders the seeded lists", () => {
		renderBoard()
		expect(screen.getByText("Backlog")).toBeTruthy()
		expect(screen.getByText("In Progress")).toBeTruthy()
		expect(screen.getByText("Done")).toBeTruthy()
	})

	it("adds a new list through the ghost column", async () => {
		renderBoard()
		await fireEvent.click(screen.getByRole("button", { name: /add list/i }))
		await fireEvent.update(screen.getByPlaceholderText(/list title/i), "QA")
		await fireEvent.click(screen.getByRole("button", { name: /^add$/i }))
		expect(screen.getByText("QA")).toBeTruthy()
	})

	it("moves an issue from one list to another via drag and drop", async () => {
		renderBoard()
		await nextTick()

		// The first Backlog card and the In Progress / Done zones.
		const card = screen.getByText("Set up project repository").closest("[data-dnd-item]") as HTMLElement
		const zones = Array.from(document.querySelectorAll("[data-dnd-zone]")) as HTMLElement[]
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

		card.dispatchEvent(ev("pointerdown", 50, 20))
		window.dispatchEvent(ev("pointermove", 660, 20)) // over Done (left 600..880)
		window.dispatchEvent(ev("pointerup", 660, 20))
		await nextTick()

		// Done is the third column; the card now lives there.
		expect(target.querySelector("[data-dnd-item]")).toBeTruthy()
		expect(target.textContent).toContain("Set up project repository")
	})
})
