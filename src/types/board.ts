export type Priority = "low" | "medium" | "high"

export interface Label {
	id: string
	name: string
	color: string
}

export interface Issue {
	id: string
	title: string
	description: string
	labels: Label[]
	priority: Priority
}

export interface List {
	id: string
	title: string
	issues: Issue[]
}

export interface IssueInput {
	title: string
	description: string
	labels: Label[]
	priority: Priority
}
