import { describe, it, expect, vi } from "vitest"
import { defineComponent, h, provide } from "vue"
import { render, screen } from "@testing-library/vue"
import IssueCard from "./IssueCard.vue"
import { createDragAndDrop } from "@/lib/dnd"
import { dndKey } from "@/lib/dnd/dndKey"
import type { Issue } from "@/types/board"

const issue: Issue = {
	id: "i1",
	title: "First task",
	description: "Some details",
	labels: [],
	priority: "high",
}

function renderCard(withDnd: boolean) {
	const dnd = createDragAndDrop<Issue>()
	const onClick = vi.fn()
	const Wrapper = defineComponent({
		setup() {
			if (withDnd) provide(dndKey, dnd)
			return () => h(IssueCard, { issue, listId: "l1", onClick })
		},
	})
	render(Wrapper)
	return { dnd, onClick }
}

describe("IssueCard", () => {
	it("renders the issue title and priority", () => {
		renderCard(false)
		expect(screen.getByText("First task")).toBeTruthy()
		expect(screen.getByText(/high/i)).toBeTruthy()
	})

	it("starts a drag once the pointer passes the threshold", async () => {
		const { dnd } = renderCard(true)
		const card = screen.getByText("First task").closest("[data-dnd-item]") as HTMLElement
		expect(card).toBeTruthy()
		card.getBoundingClientRect = () =>
			({ top: 0, left: 0, right: 100, bottom: 40, width: 100, height: 40, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect
		card.dispatchEvent(new MouseEvent("pointerdown", { clientX: 10, clientY: 10, button: 0, bubbles: true }))
		window.dispatchEvent(new MouseEvent("pointermove", { clientX: 40, clientY: 40, bubbles: true }))
		expect(dnd.state.value?.payload.id).toBe("i1")
		window.dispatchEvent(new MouseEvent("pointerup", { clientX: 40, clientY: 40, bubbles: true }))
	})
})
