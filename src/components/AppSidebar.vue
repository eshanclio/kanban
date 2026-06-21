<script setup lang="ts">
import { Home, KanbanSquare, Settings } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import {
	Sidebar,
	SidebarContent,
	SidebarGroup,
	SidebarGroupLabel,
	SidebarHeader,
	SidebarMenu,
	SidebarMenuButton,
	SidebarMenuItem,
} from '@/components/ui/sidebar'

const { t } = useI18n()

const boards = [
	{ name: 'Product Board', active: true },
	{ name: 'Marketing', active: false },
]
const navItems = [
	{ key: 'nav.home', icon: Home },
	{ key: 'nav.settings', icon: Settings },
]
</script>

<template>
	<Sidebar>
		<SidebarHeader>
			<div class="flex items-center gap-2 px-2 py-1.5">
				<KanbanSquare class="h-5 w-5" />
				<span class="font-semibold">{{ t('app.title') }}</span>
			</div>
		</SidebarHeader>
		<SidebarContent>
			<SidebarGroup>
				<SidebarGroupLabel>{{ t('nav.boards') }}</SidebarGroupLabel>
				<SidebarMenu>
					<SidebarMenuItem v-for="board in boards" :key="board.name">
						<SidebarMenuButton :is-active="board.active">{{ board.name }}</SidebarMenuButton>
					</SidebarMenuItem>
				</SidebarMenu>
			</SidebarGroup>
			<SidebarGroup>
				<SidebarMenu>
					<SidebarMenuItem v-for="item in navItems" :key="item.key">
						<SidebarMenuButton>
							<component :is="item.icon" class="h-4 w-4" />
							<span>{{ t(item.key) }}</span>
						</SidebarMenuButton>
					</SidebarMenuItem>
				</SidebarMenu>
			</SidebarGroup>
		</SidebarContent>
	</Sidebar>
</template>
