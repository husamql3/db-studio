/**
 * Failure modes:
 * - `null` and `""` collapse: empty text in a nullable column becomes `""`, which the database
 *   stores instead of NULL, or a NOT NULL text column gets NULL;
 * - text loses its surrounding spaces;
 * - a non-number or `1.5` in an integer column is accepted instead of flagged;
 * - an integer past 2^53 is rounded by Number() instead of kept as its text;
 * - `false`/`0` are read as true, or an unknown word as false;
 * - a value outside the enum, broken JSON, a non-array in an array column, or an unparseable
 *   date is accepted;
 * - equal JSON in another key order counts as a change, or DEFAULT equals a JSON value that
 *   happens to read `{"default":true}`;
 * - a pending DEFAULT shows or copies as its internal object.
 */
import { describe, expect, it } from "vitest";
import { column } from "../../tests/column";
import {
	CELL_DEFAULT,
	cellMarker,
	cellText,
	parseCellText,
	sameCellValue,
} from "./cell-codec";

describe("parseCellText", () => {
	const text = column("note");

	it("turns empty text into NULL only where the column takes it", () => {
		expect(parseCellText("", text)).toEqual({ value: null });
		expect(parseCellText("", { ...text, isNullable: false })).toEqual({ value: "" });
		expect(
			parseCellText(" ", column("qty", { dataType: "number", isNullable: false })),
		).toHaveProperty("error");
	});

	it("keeps text exactly as typed", () => {
		expect(parseCellText("  spaced ", text)).toEqual({ value: "  spaced " });
	});

	it("checks numbers and whole numbers, and keeps long integers exact", () => {
		const int = column("qty", { dataType: "number", dataTypeLabel: "int" });

		expect(parseCellText(" 42 ", int)).toEqual({ value: 42 });
		expect(parseCellText("1.5", int)).toHaveProperty("error");
		expect(parseCellText("abc", int)).toHaveProperty("error");
		expect(parseCellText("9007199254740993", { ...int, dataTypeLabel: "bigint" })).toEqual({
			value: "9007199254740993",
		});
		expect(parseCellText("1.5", { ...int, dataTypeLabel: "numeric" })).toEqual({ value: 1.5 });
	});

	it("reads booleans and refuses other words", () => {
		const bool = column("on", { dataType: "boolean" });
		expect(parseCellText("FALSE", bool)).toEqual({ value: false });
		expect(parseCellText("0", bool)).toEqual({ value: false });
		expect(parseCellText("t", bool)).toEqual({ value: true });
		expect(parseCellText("maybe", bool)).toHaveProperty("error");
	});

	it("refuses a value outside the enum", () => {
		const status = column("status", { dataType: "enum", enumValues: ["open", "closed"] });

		expect(parseCellText("open", status)).toEqual({ value: "open" });
		expect(parseCellText("Open", status)).toHaveProperty("error");
	});

	it("parses JSON, and an array only into an array column", () => {
		const json = column("meta", { dataType: "json" });
		const tags = column("tags", { dataType: "array", dataTypeLabel: "array" });

		expect(parseCellText('{"a":[1]}', json)).toEqual({ value: { a: [1] } });
		expect(parseCellText("{a:1}", json)).toHaveProperty("error");
		expect(parseCellText('["a","b"]', tags)).toEqual({ value: ["a", "b"] });
		expect(parseCellText('{"a":1}', tags)).toHaveProperty("error");
	});

	it("keeps a valid date as typed and refuses an unparseable one", () => {
		const date = column("day", { dataType: "date", dataTypeLabel: "date" });

		expect(parseCellText("2026-10-29", date)).toEqual({ value: "2026-10-29" });
		expect(parseCellText("next tuesday", date)).toHaveProperty("error");
	});
});

describe("sameCellValue", () => {
	it("compares objects by content and DEFAULT by identity", () => {
		expect(sameCellValue({ a: 1, b: [2] }, { b: [2], a: 1 })).toBe(true);
		expect(sameCellValue({ a: 1 }, { a: 2 })).toBe(false);
		expect(sameCellValue(CELL_DEFAULT, { default: true })).toBe(false);
	});
});

describe("cellText and cellMarker", () => {
	it("show and copy DEFAULT as its label, never its internal value", () => {
		expect(cellText(CELL_DEFAULT)).toBe("");
		expect(cellMarker(CELL_DEFAULT)).toBe("DEFAULT");
		expect(cellMarker(null)).toBe("NULL");
		expect(cellMarker("")).toBe("EMPTY");
		expect(cellMarker(0)).toBeNull();
	});
});

describe("cellText", () => {
	it("shows NULL as no text and keeps falsy values", () => {
		expect(cellText(null)).toBe("");
		expect(cellText(undefined)).toBe("");
		expect(cellText(0)).toBe("0");
		expect(cellText(false)).toBe("false");
	});

	it("keeps a bigint's precision", () => {
		expect(cellText(9007199254740993n)).toBe("9007199254740993");
	});

	it("shows objects and arrays as JSON, not [object Object]", () => {
		expect(cellText({ meta: { role: "admin" } })).toBe('{"meta":{"role":"admin"}}');
		expect(cellText([1, 2, 3])).toBe("[1,2,3]");
	});

	it("shows a value JSON cannot write without throwing", () => {
		const circular: Record<string, unknown> = {};
		circular.self = circular;

		expect(cellText(circular)).toBe("[object Object]");
	});
});
