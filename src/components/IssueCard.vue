<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import type { Issue, Priority } from '@/types/board'
import { injectDnd } from '@/lib/dnd/dndKey'

const { t } = useI18n()

const props = defineProps<{ issue: Issue; listId: string; ghost?: boolean }>()

const priorityVariant: Record<Priority, 'secondary' | 'default' | 'destructive'> = {
	low: 'secondary',
	medium: 'default',
	high: 'destructive',
}

const cardRef = ref<InstanceType<typeof Card> | null>(null)
const dnd = props.ghost ? null : injectDnd()
if (dnd) {
	dnd.useDraggable(cardRef, { payload: props.issue, zoneId: props.listId })
}
</script>

<template>
	<Card
		ref="cardRef"
		class="cursor-grab space-y-2 p-3 transition-colors hover:bg-accent active:cursor-grabbing"
		role="button"
		tabindex="0"
	>
		<p class="line-clamp-2 text-sm font-medium leading-snug">{{ issue.title }}</p>
		<p v-if="issue.description" class="line-clamp-2 text-xs text-muted-foreground">
			{{ issue.description }}
		</p>
		<div class="flex flex-wrap items-center gap-1">
			<Badge
				v-for="label in issue.labels"
				:key="label.id"
				variant="outline"
				:style="{ borderColor: label.color, color: label.color }"
			>
				{{ label.name }}
			</Badge>
			<Badge :variant="priorityVariant[issue.priority]" class="ml-auto">
				{{ t('priority.' + issue.priority) }}
			</Badge>
		</div>
	</Card>
</template>
