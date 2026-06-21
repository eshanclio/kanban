import { describe, it, expect } from "vitest"
import { render, screen } from "@testing-library/vue"
import BoardsView from "./BoardsView.vue"

describe("BoardsView", () => {
	it("renders the nav title and the seeded board together", () => {
		render(BoardsView)
		expect(screen.getAllByText("Product Board").length).toBeGreaterThan(0) // nav title
		expect(screen.getByText("Backlog")).toBeTruthy() // a seeded list
		expect(screen.getByText("In Progress")).toBeTruthy()
	})
})
