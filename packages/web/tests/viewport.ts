import { vi } from "vitest";

/**
 * happy-dom lays nothing out, so a virtualized grid renders no rows or columns. Every element
 * reports an 800×600 viewport instead.
 */
export const giveElementsAViewport = () => {
	vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(800);
	vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(600);
};
