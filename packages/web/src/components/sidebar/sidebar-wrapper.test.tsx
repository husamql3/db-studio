import { readFileSync } from "node:fs";
import path from "node:path";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SidebarWrapper } from "./sidebar-wrapper";

/*
 * Failure modes:
 * - While the sidebar edge is dragged, the content's margin keeps its transition and trails the
 *   pointer by the transition's duration: the rule in index.css that turns it off matches nothing.
 */

const indexCss = readFileSync(path.resolve(__dirname, "../../index.css"), "utf8");

const whileResizing = /(body:has\([^)]*\)) \.rail-content\s*\{\s*transition: none;/.exec(
	indexCss,
)?.[1];

describe("SidebarWrapper resize", () => {
	it("turns off the content's margin transition while the edge is dragged", () => {
		if (!whileResizing) throw new Error("index.css no longer turns off the transition");
		render(<SidebarWrapper>content</SidebarWrapper>);

		fireEvent.mouseDown(screen.getByTitle("Drag to resize sidebar"), { clientX: 300 });
		const duringDrag = document.body.matches(whileResizing);
		fireEvent.mouseUp(document);

		expect(duringDrag).toBe(true);
		expect(document.body.matches(whileResizing)).toBe(false);
	});
});
