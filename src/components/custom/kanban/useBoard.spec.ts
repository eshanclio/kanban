import { describe, it, expect } from "vitest"
import { useBoard } from "./useBoard"
import type { IssueInput } from "./types"
import { createSeedLists, LABEL_PALETTE } from "@/data/seed"

const makeBoard = () => useBoard(createSeedLists(), LABEL_PALETTE)

const issueInput = (over: Partial<IssueInput> = {}): IssueInput => ({
	title: "New issue",
	description: "",
	labels: [],
	priority: "medium",
	...over,
})

describe("useBoard", () => {
	it("initializes with the provided lists", () => {
		const board = makeBoard()
		expect(board.lists.map((l) => l.title)).toEqual(["Backlog", "In Progress", "Done"])
	})

	it("addList appends a list and returns true", () => {
		const board = makeBoard()
		const ok = board.addList("	QA	")
		expect(ok).toBe(true)
		expect(board.lists.at(-1)?.title).toBe("QA")
		expect(board.lists.at(-1)?.issues).toEqual([])
	})

	it("addList rejects an empty title", () => {
		const board = makeBoard()
		const before = board.lists.length
		expect(board.addList("	 ")).toBe(false)
		expect(board.lists.length).toBe(before)
	})

	it("renameList updates the title and ignores empty titles", () => {
		const board = makeBoard()
		const id = board.lists[0].id
		board.renameList(id, "Ideas")
		expect(board.lists[0].title).toBe("Ideas")
		board.renameList(id, "	 ")
		expect(board.lists[0].title).toBe("Ideas")
	})

	it("deleteList removes the list", () => {
		const board = makeBoard()
		const id = board.lists[0].id
		board.deleteList(id)
		expect(board.lists.find((l) => l.id === id)).toBeUndefined()
	})

	it("addIssue appends to the right list and rejects empty titles", () => {
		const board = makeBoard()
		const id = board.lists[2].id // Done, empty
		expect(board.addIssue(id, issueInput({ title: "Ship it" }))).toBe(true)
		expect(board.lists[2].issues.at(-1)?.title).toBe("Ship it")
		expect(board.addIssue(id, issueInput({ title: "	" }))).toBe(false)
		expect(board.lists[2].issues.length).toBe(1)
	})

	it("updateIssue mutates the matching issue", () => {
		const board = makeBoard()
		const list = board.lists[1]
		const issue = list.issues[0]
		board.updateIssue(list.id, issue.id, issueInput({ title: "Renamed", priority: "low" }))
		expect(list.issues[0].title).toBe("Renamed")
		expect(list.issues[0].priority).toBe("low")
	})

	it("deleteIssue removes the matching issue", () => {
		const board = makeBoard()
		const list = board.lists[1]
		const issueId = list.issues[0].id
		board.deleteIssue(list.id, issueId)
		expect(list.issues.find((i) => i.id === issueId)).toBeUndefined()
	})

	it("moveIssue moves an issue to another list at the given index", () => {
		const board = makeBoard()
		const backlog = board.lists[0]
		const done = board.lists[2] // empty
		const issue = backlog.issues[0]
		board.moveIssue(backlog.id, issue.id, done.id, 0)
		expect(backlog.issues.find((i) => i.id === issue.id)).toBeUndefined()
		expect(done.issues[0]?.id).toBe(issue.id)
	})

	it("moveIssue reorders within the same list (post-removal index)", () => {
		const board = makeBoard()
		const backlog = board.lists[0] // [first, second]
		const first = backlog.issues[0]
		const second = backlog.issues[1]
		// Move `first` to the end: after removal the array is [second], insert at index 1.
		board.moveIssue(backlog.id, first.id, backlog.id, 1)
		expect(backlog.issues.map((i) => i.id)).toEqual([second.id, first.id])
	})

	it("moveIssue clamps an out-of-range index", () => {
		const board = makeBoard()
		const backlog = board.lists[0]
		const done = board.lists[2]
		const issue = backlog.issues[0]
		board.moveIssue(backlog.id, issue.id, done.id, 99)
		expect(done.issues.at(-1)?.id).toBe(issue.id)
	})

	it("moveIssue is a no-op on unknown ids", () => {
		const board = makeBoard()
		const backlog = board.lists[0]
		const before = backlog.issues.map((i) => i.id)
		board.moveIssue("nope", "nope", backlog.id, 0)
		board.moveIssue(backlog.id, "nope", backlog.id, 0)
		board.moveIssue(backlog.id, backlog.issues[0].id, "nope", 0)
		expect(backlog.issues.map((i) => i.id)).toEqual(before)
	})
})
