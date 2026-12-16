/** The sizes a canvas widget comes in, as a check report names them. */
export const WIDGET_SIZES = ["2x2", "4x2", "4x4"] as const
export type WidgetSize = (typeof WIDGET_SIZES)[number]
