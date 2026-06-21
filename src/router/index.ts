import { createRouter, createWebHistory } from "vue-router"
import BoardsView from "@/views/BoardsView.vue"

export const router = createRouter({
	history: createWebHistory(),
	routes: [{ path: "/", name: "Boards", component: BoardsView }],
})
