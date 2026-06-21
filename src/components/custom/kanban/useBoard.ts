import { reactive } from "vue"
import type { IssueInput, Label, List } from "@/types/board"
import { createSeedLists, LABEL_PALETTE } from "@/data/seed"

export interface BoardApi {
	lists: List[]
	labelPalette: Label[]
	addList(title: string): boolean
	renameList(listId: string, title: string): void
	deleteList(listId: string): void
	addIssue(listId: string, data: IssueInput): boolean
	updateIssue(listId: string, issueId: string, data: IssueInput): void
	deleteIssue(listId: string, issueId: string): void
	moveIssue(fromListId: string, issueId: string, toListId: string, toIndex: number): void
}

export function useBoard(): BoardApi {
	const lists = reactive<List[]>(createSeedLists())

	const findList = (listId: string) => lists.find((l) => l.id === listId)

	function addList(title: string): boolean {
		const trimmed = title.trim()
		if (!trimmed) return false
		lists.push({ id: crypto.randomUUID(), title: trimmed, issues: [] })
		return true
	}

	function renameList(listId: string, title: string): void {
		const trimmed = title.trim()
		if (!trimmed) return
		const list = findList(listId)
		if (list) list.title = trimmed
	}

	function deleteList(listId: string): void {
		const index = lists.findIndex((l) => l.id === listId)
		if (index !== -1) lists.splice(index, 1)
	}

	function addIssue(listId: string, data: IssueInput): boolean {
		const trimmed = data.title.trim()
		if (!trimmed) return false
		const list = findList(listId)
		if (!list) return false
		list.issues.push({
			id: crypto.randomUUID(),
			title: trimmed,
			description: data.description.trim(),
			labels: [...data.labels],
			priority: data.priority,
		})
		return true
	}

	function updateIssue(listId: string, issueId: string, data: IssueInput): void {
		const trimmed = data.title.trim()
		if (!trimmed) return
		const list = findList(listId)
		const issue = list?.issues.find((i) => i.id === issueId)
		if (!issue) return
		issue.title = trimmed
		issue.description = data.description.trim()
		issue.labels = [...data.labels]
		issue.priority = data.priority
	}

	function deleteIssue(listId: string, issueId: string): void {
		const list = findList(listId)
		if (!list) return
		const index = list.issues.findIndex((i) => i.id === issueId)
		if (index !== -1) list.issues.splice(index, 1)
	}

	function moveIssue(
		fromListId: string,
		issueId: string,
		toListId: string,
		toIndex: number,
	): void {
		const from = findList(fromListId)
		if (!from) return
		const fromIndex = from.issues.findIndex((i) => i.id === issueId)
		if (fromIndex === -1) return
		const to = findList(toListId)
		if (!to) return
		const [issue] = from.issues.splice(fromIndex, 1)
		const index = Math.max(0, Math.min(toIndex, to.issues.length))
		to.issues.splice(index, 0, issue)
	}

	return {
		lists,
		labelPalette: LABEL_PALETTE,
		addList,
		renameList,
		deleteList,
		addIssue,
		updateIssue,
		deleteIssue,
		moveIssue,
	}
}
