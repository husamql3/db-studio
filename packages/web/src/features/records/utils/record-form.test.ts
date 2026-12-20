/**
 * Failure modes:
 * - a field never touched is written, so the database default never applies;
 * - typed text is written as text into a number, boolean or JSON column;
 * - text a column cannot take is written anyway instead of named on its field;
 * - a record's values show as something other than the grid's text (NULL as "null", JSON as
 *   "[object Object]");
 * - a JSON string loses its quotes on the way into the form, so a record copied into the form
 *   cannot be saved ("hello" is no JSON) or saves another value ("true" becomes true).
 */
import { describe, expect, it } from "vitest";
import { column } from "../../../../tests/column";
import { readFormValues, toFormValues } from "./record-form";

const cols = [
	column("id", { dataType: "number", dataTypeLabel: "int", isNullable: false }),
	column("active", { dataType: "boolean", dataTypeLabel: "boolean" }),
	column("meta", { dataType: "json", dataTypeLabel: "jsonb" }),
	column("note"),
];

describe("toFormValues", () => {
	it("shows each column's value as text, NULL as an empty field", () => {
		expect(
			toFormValues({ id: 1, active: true, meta: { a: 1 }, note: null, extra: "x" }, cols),
		).toEqual({ id: "1", active: "true", meta: '{"a":1}', note: "" });
	});

	// SQLite and SQL Server send a JSON column as its text; the grid shows it re-encoded.
	it("shows JSON stored as text the way the grid does", () => {
		expect(toFormValues({ meta: '{"a": 1}' }, cols).meta).toBe('{"a":1}');
	});

	// MySQL tinyint(1) and SQLite send a boolean as 0/1; the boolean field only knows true/false.
	it("shows a boolean stored as 0/1 as true/false", () => {
		expect(toFormValues({ active: 1 }, cols).active).toBe("true");
		expect(toFormValues({ active: 0 }, cols).active).toBe("false");
	});
});

describe("a record through the form unedited", () => {
	const json = [column("meta", { dataType: "json", dataTypeLabel: "jsonb" })];

	it.each([
		['"hello"', "hello"],
		['"true"', "true"],
		['"null"', "null"],
		['{"a":1}', { a: 1 }],
	])("keeps the JSON value stored as %s", (stored, value) => {
		expect(readFormValues(toFormValues({ meta: stored }, json), json)).toEqual({
			values: { meta: value },
		});
	});
});

describe("readFormValues", () => {
	it("writes typed values and leaves untouched fields out", () => {
		expect(readFormValues({ id: "7", active: "false", meta: '{"a":[1]}' }, cols)).toEqual({
			values: { id: 7, active: false, meta: { a: [1] } },
		});
	});

	it("names each field whose text the column cannot take", () => {
		expect(readFormValues({ id: "", active: "maybe", note: "ok" }, cols)).toEqual({
			errors: { id: "Required", active: "Not true or false" },
		});
	});
});
