import type { Label, List } from "@/components/custom/kanban/types"

export const LABEL_PALETTE: Label[] = [
	{ id: "lbl-bug", name: "Bug", color: "#ef4444" },
	{ id: "lbl-feature", name: "Feature", color: "#3b82f6" },
	{ id: "lbl-chore", name: "Chore", color: "#a855f7" },
	{ id: "lbl-urgent", name: "Urgent", color: "#f59e0b" },
]

export function createSeedLists(): List[] {
	return [
		{
			id: crypto.randomUUID(),
			title: "Backlog",
			issues: [
				{
					id: crypto.randomUUID(),
					title: "Set up project repository",
					description: "Initialize the repo and CI.",
					labels: [LABEL_PALETTE[2]],
					priority: "low",
				},
				{
					id: crypto.randomUUID(),
					title: "Design database schema",
					description: "Draft the initial tables and relations.",
					labels: [LABEL_PALETTE[1]],
					priority: "medium",
				},
			],
		},
		{
			id: crypto.randomUUID(),
			title: "In Progress",
			issues: [
				{
					id: crypto.randomUUID(),
					title: "Fix login redirect loop",
					description: "Users bounce between /login and /home.",
					labels: [LABEL_PALETTE[0], LABEL_PALETTE[3]],
					priority: "high",
				},
			],
		},
		{
			id: crypto.randomUUID(),
			title: "Done",
			issues: [],
		},
	]
}
