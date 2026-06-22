import { describe, it, expect } from "vitest"
import { defineComponent, h } from "vue"
import { render, screen } from "@testing-library/vue"
import { SidebarProvider } from "@/components/ui/sidebar"
import BoardNav from "./BoardNav.vue"

describe("BoardNav", () => {
	it("renders the board title", () => {
		const Wrapper = defineComponent({
			setup() {
				return () => h(SidebarProvider, () => h(BoardNav, { title: "My Board" }))
			},
		})
		render(Wrapper)
		expect(screen.getByText("My Board")).toBeTruthy()
	})
})
