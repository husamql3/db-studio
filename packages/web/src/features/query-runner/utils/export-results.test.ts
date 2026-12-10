import { describe, expect, it } from "vitest";
import { resultsToCsv } from "./export-results";

/*
 * Failure modes:
 * - A comma, quote or line break inside a value splits it into extra cells or rows.
 * - A quote inside a quoted value is left single, so the rest of the file shifts.
 * - NULL is written as the text "null" (or "undefined"), so it reads back as a string.
 * - A JSON or array value is written as "[object Object]".
 * - Cells follow each row's key order instead of the result's column order, so values land
 *   under the wrong header.
 * - A column name that needs quoting breaks the header row.
 */

describe("resultsToCsv", () => {
	it("quotes values holding commas, quotes or line breaks", () => {
		const csv = resultsToCsv({
			columns: ["id", "note"],
			rows: [
				{ id: 1, note: "Paris, France" },
				{ id: 2, note: 'He said "hi"' },
				{ id: 3, note: "line one\nline two" },
				{ id: 4, note: "carriage\rreturn" },
			],
		});

		expect(csv).toBe(
			[
				"id,note",
				'1,"Paris, France"',
				'2,"He said ""hi"""',
				'3,"line one\nline two"',
				'4,"carriage\rreturn"',
			].join("\r\n"),
		);
	});

	it("writes NULL as an empty cell and objects as JSON", () => {
		const csv = resultsToCsv({
			columns: ["a", "b", "c", "d"],
			rows: [{ a: null, b: undefined, c: { tags: ["x", "y"] }, d: false }],
		});

		expect(csv).toBe('a,b,c,d\r\n,,"{""tags"":[""x"",""y""]}",false');
	});

	it("orders cells by the result's columns and quotes awkward column names", () => {
		const csv = resultsToCsv({
			columns: ["last, first", "id"],
			rows: [{ id: 7, "last, first": "Rossi, Sofia" }],
		});

		expect(csv).toBe('"last, first",id\r\n"Rossi, Sofia",7');
	});
});
