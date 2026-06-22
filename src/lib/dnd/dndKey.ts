import { inject, type InjectionKey } from "vue"
import type { DragAndDrop } from "./useDragAndDrop"
import type { Issue } from "@/components/custom/kanban/types"

export const dndKey: InjectionKey<DragAndDrop<Issue>> = Symbol("dnd")

/** Returns the board DnD context, or null when no provider is present. */
export function injectDnd(): DragAndDrop<Issue> | null {
	return inject(dndKey, null)
}
