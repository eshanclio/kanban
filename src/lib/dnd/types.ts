export interface Rect {
	top: number
	left: number
	right: number
	bottom: number
	width: number
	height: number
}

export interface Point {
	x: number
	y: number
}

export type Axis = "x" | "y"

export interface DropTarget {
	zoneId: string
	index: number
}

export interface DragState<T> {
	payload: T
	fromZone: string
	pointer: Point
	/** Offset from the dragged element's top-left to the pointer at grab time. */
	grab: Point
	size: { width: number; height: number }
	target: DropTarget | null
}

export interface DropEvent<T> {
	payload: T
	fromZone: string
	toZone: string
	toIndex: number
}
