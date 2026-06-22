<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { injectDnd } from '@/lib/dnd/dndKey'
import { MoreHorizontal, Plus } from 'lucide-vue-next'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import IssueCard from './IssueCard.vue'
import IssueDialog from './IssueDialog.vue'
import type { Issue, IssueInput, List } from '@/types/board'
import { useBoardApi } from '@/components/custom/kanban/boardKey'

const props = defineProps<{ list: List }>()
const board = useBoardApi()
const { t } = useI18n()

const dnd = injectDnd()
const bodyRef = ref<HTMLElement | null>(null)
if (dnd) {
	dnd.useDropZone(bodyRef, { zoneId: props.list.id, axis: 'y' })
	dnd.useAutoScroll(bodyRef, 'y')
}

const draggingId = computed(() => {
	const s = dnd?.state.value
	return s && s.fromZone === props.list.id ? s.payload.id : null
})

const visibleIssues = computed(() =>
	props.list.issues.filter((i) => i.id !== draggingId.value),
)

const placeholderHeight = computed(() => dnd?.state.value?.size.height ?? 0)

function isPlaceholderAt(index: number): boolean {
	const t = dnd?.state.value?.target
	return !!t && t.zoneId === props.list.id && t.index === index
}

const dialogOpen = ref(false)
const editingIssue = ref<Issue | null>(null)

const renaming = ref(false)
const draftTitle = ref('')
const confirmDeleteOpen = ref(false)

function openAdd() {
	editingIssue.value = null
	dialogOpen.value = true
}

function openEdit(issue: Issue) {
	editingIssue.value = issue
	dialogOpen.value = true
}

function onSubmit(data: IssueInput) {
	if (editingIssue.value) {
		board.updateIssue(props.list.id, editingIssue.value.id, data)
	} else {
		board.addIssue(props.list.id, data)
	}
}

function onDelete() {
	if (editingIssue.value) board.deleteIssue(props.list.id, editingIssue.value.id)
	dialogOpen.value = false
}

function startRename() {
	draftTitle.value = props.list.title
	renaming.value = true
}

function commitRename() {
	board.renameList(props.list.id, draftTitle.value)
	renaming.value = false
}
</script>

<template>
	<div class="flex max-h-full w-72 shrink-0 flex-col rounded-lg bg-muted/50">
		<header class="flex items-center gap-2 px-3 py-2">
			<Input
				v-if="renaming"
				v-model="draftTitle"
				class="h-7"
				autofocus
				@blur="commitRename"
				@keyup.enter="commitRename"
			/>
			<h2 v-else class="flex-1 truncate text-sm font-semibold">{{ list.title }}</h2>
			<span class="text-xs text-muted-foreground">{{ list.issues.length }}</span>
			<DropdownMenu>
				<DropdownMenuTrigger as-child>
					<Button variant="ghost" size="icon" class="h-7 w-7">
						<MoreHorizontal class="h-4 w-4" />
					</Button>
				</DropdownMenuTrigger>
				<DropdownMenuContent align="end">
					<DropdownMenuItem @click="startRename">{{ t('list.rename') }}</DropdownMenuItem>
					<DropdownMenuItem class="text-destructive" @click="confirmDeleteOpen = true">
						{{ t('list.delete') }}
					</DropdownMenuItem>
				</DropdownMenuContent>
			</DropdownMenu>
		</header>

		<div ref="bodyRef" class="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-3 pb-2">
			<p
				v-if="visibleIssues.length === 0 && !isPlaceholderAt(0)"
				class="py-6 text-center text-xs text-muted-foreground"
			>
				{{ t('list.empty') }}
			</p>
			<template v-for="(issue, i) in visibleIssues" :key="issue.id">
				<div
					v-if="isPlaceholderAt(i)"
					data-dnd-placeholder
					class="rounded-lg border-2 border-dashed border-muted-foreground/30"
					:style="{ height: placeholderHeight + 'px' }"
				/>
				<IssueCard
					:issue="issue"
					:list-id="list.id"
					@click="openEdit(issue)"
					@keydown.enter.prevent="openEdit(issue)"
					@keydown.space.prevent="openEdit(issue)"
				/>
			</template>
			<div
				v-if="isPlaceholderAt(visibleIssues.length)"
				data-dnd-placeholder
				class="rounded-lg border-2 border-dashed border-muted-foreground/30"
				:style="{ height: placeholderHeight + 'px' }"
			/>
		</div>

		<footer class="p-2">
			<Button variant="ghost" class="w-full justify-start" @click="openAdd">
				<Plus class="mr-2 h-4 w-4" /> {{ t('list.addIssue') }}
			</Button>
		</footer>

		<IssueDialog v-model:open="dialogOpen" :issue="editingIssue" @submit="onSubmit" @delete="onDelete" />

		<AlertDialog v-model:open="confirmDeleteOpen">
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>{{ t('list.deleteTitle', { title: list.title }) }}</AlertDialogTitle>
					<AlertDialogDescription>
						{{ t('list.deleteWarning', { count: list.issues.length }, list.issues.length) }}
					</AlertDialogDescription>
				</AlertDialogHeader>
				<AlertDialogFooter>
					<AlertDialogCancel>{{ t('common.cancel') }}</AlertDialogCancel>
					<AlertDialogAction @click="board.deleteList(list.id)">{{ t('common.delete') }}</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	</div>
</template>
