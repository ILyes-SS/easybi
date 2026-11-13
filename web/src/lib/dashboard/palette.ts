/**
 * The eight chart colours, in a fixed order, for light and dark backgrounds.
 *
 * The order is not cosmetic: neighbouring colours were checked to stay
 * distinguishable for colour-blind readers, so series must take colours in
 * this order (first series = first colour) and never skip or shuffle.
 * Dark values are the same hues, adjusted for a dark background.
 */
export const SERIES_COLORS = {
  light: ["#2a78d6", "#eb6834", "#1baf7a", "#eda100", "#e87ba4", "#008300", "#6250d6", "#e34948"],
  dark: ["#3987e5", "#d95926", "#199e70", "#c98500", "#d55181", "#008300", "#9085e9", "#e66767"],
};
export const COLOR_NAMES = ["Blue", "Orange", "Aqua", "Yellow", "Pink", "Green", "Violet", "Red"];

/** Colours of everything in a chart that is not data: text, axis lines, the card behind it. */
export const CHART_INK = {
  light: { text: "#52514e", line: "#e7e5e0", surface: "#ffffff" },
  dark: { text: "#c3c2b7", line: "#383835", surface: "#171717" },
};
