<script setup lang="ts">
import { computed, provide } from 'vue'
import { useI18n } from 'vue-i18n'
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar'
import AppSidebar from '@/components/AppSidebar.vue'
import BoardNav from '@/components/custom/kanban/BoardNav.vue'
import KanbanBoard from '@/components/custom/kanban/KanbanBoard.vue'
import { useBoard } from '@/components/custom/kanban/useBoard'
import { boardKey } from '@/components/custom/kanban/boardKey'
import { createSeedLists, LABEL_PALETTE } from '@/data/seed'

const board = useBoard(createSeedLists(), LABEL_PALETTE)
provide(boardKey, board)

const { t } = useI18n()
const boardTitle = computed(() => t('board.title'))
</script>

<template>
	<SidebarProvider>
		<AppSidebar />
		<SidebarInset class="h-screen min-w-0">
			<BoardNav :title="boardTitle" />
			<div class="min-h-0 flex-1">
				<KanbanBoard />
			</div>
		</SidebarInset>
	</SidebarProvider>
</template>
