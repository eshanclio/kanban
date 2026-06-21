import { inject, type InjectionKey } from "vue"
import type { BoardApi } from "./useBoard"

export const boardKey: InjectionKey<BoardApi> = Symbol("board-api")

export function useBoardApi(): BoardApi {
	const api = inject(boardKey)
	if (!api) throw new Error("No board api provided. Did you forget to provide(boardKey)?")
	return api
}
