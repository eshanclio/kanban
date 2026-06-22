import { describe, it, expect } from "vitest"
import { defineComponent, h, provide, ref } from "vue"
import { render, screen, fireEvent } from "@testing-library/vue"
import IssueDialog from "./IssueDialog.vue"
import { boardKey } from "@/components/custom/kanban/boardKey"
import { useBoard } from "@/components/custom/kanban/useBoard"
import { createSeedLists, LABEL_PALETTE } from "@/data/seed"
import type { IssueInput } from "./types"

function renderDialog(props: Record<string, unknown>, onSubmit?: (d: IssueInput) => void) {
	const Wrapper = defineComponent({
		setup() {
			provide(boardKey, useBoard(createSeedLists(), LABEL_PALETTE))
			const open = ref(true)
			// eslint-disable-next-line @typescript-eslint/no-explicit-any
			return () =>
				h(IssueDialog, {
					open: open.value,
					"onUpdate:open": (v: boolean) => (open.value = v),
					onSubmit,
					...props,
				} as any)
		},
	})
	return render(Wrapper)
}

describe("IssueDialog", () => {
	it("disables Save when the title is empty (add mode)", async () => {
		renderDialog({ issue: null })
		const save = (await screen.findByRole("button", { name: /save/i })) as HTMLButtonElement
		expect(save.disabled).toBe(true)
		await fireEvent.update(await screen.findByLabelText(/title/i), "A new task")
		expect(save.disabled).toBe(false)
	})

	it("emits submit with the entered values", async () => {
		let submitted: IssueInput | null = null
		renderDialog({ issue: null }, (d) => (submitted = d))
		await fireEvent.update(await screen.findByLabelText(/title/i), "Write docs")
		await fireEvent.update(await screen.findByLabelText(/description/i), "Cover the API.")
		await fireEvent.click(await screen.findByRole("button", { name: /save/i }))
		expect(submitted).toMatchObject({ title: "Write docs", description: "Cover the API." })
	})

	it("prefills fields in edit mode", async () => {
		renderDialog({
			issue: { id: "i1", title: "Existing", description: "desc", labels: [], priority: "high" },
		})
		expect(((await screen.findByLabelText(/title/i)) as HTMLInputElement).value).toBe("Existing")
		expect(await screen.findByRole("button", { name: /delete/i })).toBeTruthy()
	})
})
