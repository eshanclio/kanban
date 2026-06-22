<script setup lang="ts">
import { computed, nextTick, onMounted, provide, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Plus } from 'lucide-vue-next'
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import KanbanList from './KanbanList.vue'
import IssueCard from './IssueCard.vue'
import { useBoardApi } from '@/components/custom/kanban/boardKey'
import { createDragAndDrop } from '@/lib/dnd'
import { dndKey } from '@/lib/dnd/dndKey'
import type { Issue } from '@/types/board'

const { t } = useI18n()
const board = useBoardApi()

const dnd = createDragAndDrop<Issue>()
dnd.onDrop((e) => board.moveIssue(e.fromZone, e.payload.id, e.toZone, e.toIndex))
provide(dndKey, dnd)

const viewportRef = ref<HTMLElement | null>(null)
onMounted(() => {
	viewportRef.value = document.querySelector('.board-scroll [data-slot="scroll-area-viewport"]')
})
dnd.useAutoScroll(viewportRef, 'x')

const ghostStyle = computed(() => {
	const s = dnd.state.value
	if (!s) return {}
	return {
		left: `${s.pointer.x - s.grab.x}px`,
		top: `${s.pointer.y - s.grab.y}px`,
		width: `${s.size.width}px`,
	}
})

const adding = ref(false)
const newTitle = ref('')
const inputRef = ref<InstanceType<typeof Input> | null>(null)

async function startAdding() {
	adding.value = true
	newTitle.value = ''
	await nextTick()
	;(inputRef.value?.$el as HTMLInputElement | undefined)?.focus?.()
}

function commitAdd() {
	if (board.addList(newTitle.value)) {
		newTitle.value = ''
		adding.value = false
	}
}

function cancelAdd() {
	adding.value = false
	newTitle.value = ''
}
</script>

<template>
	<ScrollArea class="board-scroll h-full w-full">
		<div class="flex h-full items-start gap-4 p-4">
			<KanbanList v-for="list in board.lists" :key="list.id" :list="list" />

			<div class="w-72 shrink-0">
				<div v-if="adding" class="flex flex-col gap-2 rounded-lg bg-muted/50 p-2">
					<Input
						ref="inputRef"
						v-model="newTitle"
						:placeholder="t('board.listTitlePlaceholder')"
						@keyup.enter="commitAdd"
						@keyup.esc="cancelAdd"
					/>
					<div class="flex gap-2">
						<Button size="sm" @click="commitAdd">{{ t('common.add') }}</Button>
						<Button size="sm" variant="ghost" @click="cancelAdd">{{ t('common.cancel') }}</Button>
					</div>
				</div>
				<Button v-else variant="ghost" class="w-full justify-start" @click="startAdding">
					<Plus class="mr-2 h-4 w-4" /> {{ t('board.addList') }}
				</Button>
			</div>
		</div>
		<ScrollBar orientation="horizontal" />
		<Teleport to="body">
			<div
				v-if="dnd.state.value"
				class="pointer-events-none fixed z-50 rotate-3 opacity-90 shadow-xl"
				:style="ghostStyle"
			>
				<IssueCard :issue="dnd.state.value.payload" :list-id="dnd.state.value.fromZone" ghost />
			</div>
		</Teleport>
	</ScrollArea>
</template>
