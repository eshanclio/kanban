import { describe, it, expect } from "vitest"
import { defineComponent, h, provide, nextTick } from "vue"
import { render, screen } from "@testing-library/vue"
import KanbanList from "./KanbanList.vue"
import { boardKey } from "@/components/custom/kanban/boardKey"
import { useBoard } from "@/components/custom/kanban/useBoard"
import { createSeedLists, LABEL_PALETTE } from "@/data/seed"
import type { Issue, List } from "./types"
import { createDragAndDrop } from "@/lib/dnd"
import { dndKey } from "@/lib/dnd/dndKey"

function renderList(list: List) {
	const Wrapper = defineComponent({
		setup() {
			provide(boardKey, useBoard(createSeedLists(), LABEL_PALETTE))
			return () => h(KanbanList, { list })
		},
	})
	return render(Wrapper)
}

function renderListWithDnd(list: List) {
	const dnd = createDragAndDrop<Issue>()
	const Wrapper = defineComponent({
		setup() {
			provide(boardKey, useBoard(createSeedLists(), LABEL_PALETTE))
			provide(dndKey, dnd)
			return () => h(KanbanList, { list })
		},
	})
	render(Wrapper)
	return { dnd }
}

describe("KanbanList", () => {
	it("renders the title and its issues", () => {
		renderList({
			id: "l1",
			title: "To Do",
			issues: [
				{ id: "i1", title: "First task", description: "", labels: [], priority: "medium" },
			],
		})
		expect(screen.getByText("To Do")).toBeTruthy()
		expect(screen.getByText("First task")).toBeTruthy()
	})

	it("shows a placeholder when there are no issues", () => {
		renderList({ id: "l2", title: "Empty", issues: [] })
		expect(screen.getByText(/no issues yet/i)).toBeTruthy()
	})

	it("renders a placeholder at the target index for this zone", async () => {
		const list: List = {
			id: "l1",
			title: "To Do",
			issues: [
				{ id: "a", title: "Card A", description: "", labels: [], priority: "low" },
				{ id: "b", title: "Card B", description: "", labels: [], priority: "low" },
			],
		}
		const { dnd } = renderListWithDnd(list)
		dnd.state.value = {
			payload: { id: "x", title: "Dragged", description: "", labels: [], priority: "low" },
			fromZone: "other",
			pointer: { x: 0, y: 0 },
			grab: { x: 0, y: 0 },
			size: { width: 100, height: 40 },
			target: { zoneId: "l1", index: 1 },
		}
		await nextTick()
		expect(document.querySelectorAll("[data-dnd-placeholder]")).toHaveLength(1)
	})

	it("hides the dragged source card from its own list", async () => {
		const list: List = {
			id: "l1",
			title: "To Do",
			issues: [{ id: "a", title: "Card A", description: "", labels: [], priority: "low" }],
		}
		const { dnd } = renderListWithDnd(list)
		dnd.state.value = {
			payload: { id: "a", title: "Card A", description: "", labels: [], priority: "low" },
			fromZone: "l1",
			pointer: { x: 0, y: 0 },
			grab: { x: 0, y: 0 },
			size: { width: 100, height: 40 },
			target: { zoneId: "l1", index: 0 },
		}
		await nextTick()
		expect(screen.queryByText("Card A")).toBeNull()
	})

	it("hides \"No issues yet\" while an issue hovers over the empty list", async () => {
		const list: List = { id: "l1", title: "To Do", issues: [] }
		const { dnd } = renderListWithDnd(list)
		expect(screen.getByText(/no issues yet/i)).toBeTruthy()
		dnd.state.value = {
			payload: { id: "x", title: "Dragged", description: "", labels: [], priority: "low" },
			fromZone: "other",
			pointer: { x: 0, y: 0 },
			grab: { x: 0, y: 0 },
			size: { width: 100, height: 40 },
			target: { zoneId: "l1", index: 0 },
		}
		await nextTick()
		expect(screen.queryByText(/no issues yet/i)).toBeNull()
		expect(document.querySelectorAll("[data-dnd-placeholder]")).toHaveLength(1)
	})
})
