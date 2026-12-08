// Small helpers every module uses. Top-level names here must not be reused in another module (the build inlines them all).
export const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const colorVar = c => `--pc: var(--c-${["slate", "blue", "teal", "violet", "pink", "amber", "green", "red"].includes(c) ? c : "slate"})`;
/** Rough text width in px for the page's sans font at a given size: good enough to size label backgrounds. */
export const textW = (s, size = 12) => String(s || "").length * size * 0.56;
