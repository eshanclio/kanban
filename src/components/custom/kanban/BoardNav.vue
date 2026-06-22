<script setup lang="ts">
import { SidebarTrigger } from '@/components/ui/sidebar'

defineProps<{ title: string }>()
</script>

<template>
	<header class="flex h-14 shrink-0 items-center gap-3 border-b px-4">
		<SidebarTrigger />
		<h1 class="text-base font-semibold">{{ title }}</h1>
	</header>
</template>
