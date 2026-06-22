import { describe, it, expect } from "vitest"
import { defineComponent, h, provide } from "vue"
import { render } from "@testing-library/vue"
import { boardKey, useBoardApi } from "./boardKey"
import { useBoard } from "./useBoard"
import { createSeedLists, LABEL_PALETTE } from "@/data/seed"

describe("useBoardApi", () => {
	it("returns the provided board api", () => {
		let seen: string[] = []
		const Child = defineComponent({
			setup() {
				const api = useBoardApi()
				seen = api.lists.map((l) => l.title)
				return () => h("div")
			},
		})
		const Parent = defineComponent({
			setup() {
				provide(boardKey, useBoard(createSeedLists(), LABEL_PALETTE))
				return () => h(Child)
			},
		})
		render(Parent)
		expect(seen).toEqual(["Backlog", "In Progress", "Done"])
	})

	it("throws when no board api is provided", () => {
		const Orphan = defineComponent({
			setup() {
				useBoardApi()
				return () => h("div")
			},
		})
		expect(() => render(Orphan)).toThrow(/board api/i)
	})
})
