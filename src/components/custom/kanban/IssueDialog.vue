<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
	Dialog,
	DialogContent,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from '@/components/ui/select'
import type { Issue, IssueInput, Label as LabelTag, Priority } from '@/types/board'
import { useBoardApi } from '@/components/custom/kanban/boardKey'
import { useI18n } from 'vue-i18n'

const props = defineProps<{ open: boolean; issue: Issue | null }>()
const emit = defineEmits<{
	'update:open': [boolean]
	submit: [IssueInput]
	delete: []
}>()

const { t } = useI18n()
const { labelPalette } = useBoardApi()

const title = ref('')
const description = ref('')
const priority = ref<Priority>('medium')
const selectedLabels = ref<LabelTag[]>([])

const isEdit = computed(() => props.issue !== null)
const canSave = computed(() => title.value.trim().length > 0)

watch(
	() => props.open,
	(open) => {
		if (!open) return
		title.value = props.issue?.title ?? ''
		description.value = props.issue?.description ?? ''
		priority.value = props.issue?.priority ?? 'medium'
		selectedLabels.value = props.issue ? [...props.issue.labels] : []
	},
	{ immediate: true },
)

function toggleLabel(label: LabelTag) {
	const exists = selectedLabels.value.some((l) => l.id === label.id)
	selectedLabels.value = exists
		? selectedLabels.value.filter((l) => l.id !== label.id)
		: [...selectedLabels.value, label]
}

function isSelected(label: LabelTag) {
	return selectedLabels.value.some((l) => l.id === label.id)
}

function onSave() {
	if (!canSave.value) return
	emit('submit', {
		title: title.value,
		description: description.value,
		labels: selectedLabels.value,
		priority: priority.value,
	})
	emit('update:open', false)
}
</script>

<template>
	<Dialog :open="open" @update:open="emit('update:open', $event)">
		<DialogContent class="flex max-h-[85vh] flex-col sm:max-w-md">
			<DialogHeader>
				<DialogTitle>{{ isEdit ? t('issue.editTitle') : t('issue.addTitle') }}</DialogTitle>
			</DialogHeader>

			<ScrollArea class="dialog-scroll -mr-2 min-h-0 flex-1 pr-2">
				<div class="space-y-4">
					<div class="space-y-1.5">
						<Label for="issue-title">{{ t('issue.title') }}</Label>
						<Input id="issue-title" v-model="title" :placeholder="t('issue.titlePlaceholder')" />
					</div>

					<div class="space-y-1.5">
						<Label for="issue-description">{{ t('issue.description') }}</Label>
						<Textarea id="issue-description" v-model="description" rows="3" />
					</div>

					<div class="space-y-1.5">
						<Label for="issue-priority">{{ t('issue.priority') }}</Label>
						<Select
							:model-value="priority"
							@update:model-value="(v) => (priority = v as Priority)"
						>
							<SelectTrigger id="issue-priority">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								<SelectItem value="low">{{ t('priority.low') }}</SelectItem>
								<SelectItem value="medium">{{ t('priority.medium') }}</SelectItem>
								<SelectItem value="high">{{ t('priority.high') }}</SelectItem>
							</SelectContent>
						</Select>
					</div>

					<div class="space-y-1.5">
						<Label>{{ t('issue.labels') }}</Label>
						<div class="flex flex-wrap gap-1.5">
							<Badge
								v-for="label in labelPalette"
								:key="label.id"
								:variant="isSelected(label) ? 'default' : 'outline'"
								class="cursor-pointer"
								:style="isSelected(label) ? { backgroundColor: label.color, borderColor: label.color } : { borderColor: label.color, color: label.color }"
								@click="toggleLabel(label)"
							>
								{{ label.name }}
							</Badge>
						</div>
					</div>
				</div>
			</ScrollArea>

			<DialogFooter class="gap-2 sm:justify-between">
				<Button v-if="isEdit" variant="destructive" @click="emit('delete')">{{ t('common.delete') }}</Button>
				<Button :disabled="!canSave" @click="onSave">{{ t('common.save') }}</Button>
			</DialogFooter>
		</DialogContent>
	</Dialog>
</template>
