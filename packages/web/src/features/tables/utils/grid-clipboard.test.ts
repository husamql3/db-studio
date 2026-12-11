/**
 * Failure modes:
 * - a blank line in a pasted single column (an empty cell) is dropped, so later values shift up
 *   into the wrong rows;
 * - the trailing newline spreadsheets append becomes an extra empty row that clears a cell;
 * - a quoted cell holding a tab or newline is split into several cells or rows;
 * - an unquoted cell with a quote inside (`5" screen`) is read as the start of a quoted field;
 * - copied text with a tab, newline or quote in a value pastes back into the wrong cells.
 */
import { describe, expect, it } from "vitest";
import { parseClipboardText, toClipboardText } from "./grid-clipboard";

describe("parseClipboardText", () => {
	it("keeps an empty cell in a single pasted column", () => {
		expect(parseClipboardText("a\n\nc\n")).toEqual([["a"], [""], ["c"]]);
	});

	it("drops only the trailing line break, also CRLF", () => {
		expect(parseClipboardText("1\t2\r\n3\t4\r\n")).toEqual([
			["1", "2"],
			["3", "4"],
		]);
	});

	it("reads a quoted cell with a tab, newline and escaped quote as one cell", () => {
		expect(parseClipboardText('"a\tb\nc ""d"""\tx')).toEqual([['a\tb\nc "d"', "x"]]);
	});

	it("keeps a quote inside an unquoted cell", () => {
		expect(parseClipboardText('5" screen\tok')).toEqual([['5" screen', "ok"]]);
	});

	it("round-trips copied values that hold tabs, newlines and quotes", () => {
		const rows = [
			["name", "note"],
			['say "hi"', "line1\nline2"],
			["tab\there", ""],
		];

		expect(parseClipboardText(toClipboardText(rows))).toEqual(rows);
	});
});
