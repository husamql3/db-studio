/**
 * Failure modes:
 * - `/` does nothing on layouts that type it with Shift (Turkish Q, German: Shift+7), because the
 *   shortcut refuses events with modifiers.
 */
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { VisualizerToolbar } from "./visualizer-toolbar";

describe("visualizer table search shortcut", () => {
	it("focuses the search when `/` is typed with Shift", () => {
		render(
			<VisualizerToolbar
				tables={[]}
				schemaFilter={undefined}
				onPick={() => {}}
			/>,
		);

		fireEvent.keyDown(document.body, { key: "/", code: "Digit7", shiftKey: true });

		expect(document.activeElement).toBe(screen.getByLabelText("Search tables"));
	});
});
