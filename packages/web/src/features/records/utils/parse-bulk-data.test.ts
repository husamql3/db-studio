import { describe, expect, it } from "vitest";
import { column } from "../../../../tests/column";
import { parseBulkData } from "./parse-bulk-data";

describe("parseBulkData", () => {
	describe("JSON parsing", () => {
		it("should wrap a single JSON object in an array", () => {
			expect(parseBulkData('{"name": "John", "age": 30}', [])).toEqual([
				{ name: "John", age: 30 },
			]);
		});

		it("should surface the underlying syntax detail in the JSON error message", () => {
			// Malformed JSON that starts like an array so the JSON branch is taken.
			expect(() => parseBulkData('[{"name": "John", }]', [])).toThrow(
				/Invalid JSON format: \S/,
			);
		});
	});

	describe("CSV parsing", () => {
		it("should parse comma-separated CSV", () => {
			const input = "name,age,email\nJohn,30,john@example.com\nJane,28,jane@example.com";
			const result = parseBulkData(input, []);
			expect(result).toEqual([
				{ name: "John", age: 30, email: "john@example.com" },
				{ name: "Jane", age: 28, email: "jane@example.com" },
			]);
		});

		it("should parse tab-separated CSV", () => {
			const input = "name\tage\temail\nJohn\t30\tjohn@example.com";
			const result = parseBulkData(input, []);
			expect(result).toEqual([{ name: "John", age: 30, email: "john@example.com" }]);
		});

		it("should read cells pasted from a spreadsheet, where a quote inside a cell is literal", () => {
			const input = 'item\tsize\n12" ruler\tsmall\n"two\nlines"\tlarge';
			expect(parseBulkData(input, [])).toEqual([
				{ item: '12" ruler', size: "small" },
				{ item: "two\nlines", size: "large" },
			]);
		});

		it("should keep a quoted newline inside its field", () => {
			// Splitting lines first turned this into three records, one with a made-up id.
			const input = 'id,note\n1,"first line\nsecond line"\r\n2,ok';
			const result = parseBulkData(input, []);
			expect(result).toEqual([
				{ id: 1, note: "first line\nsecond line" },
				{ id: 2, note: "ok" },
			]);
		});

		it("should reject a row whose field count does not match the header", () => {
			expect(() => parseBulkData("name,age\nJohn,30,extra", [])).toThrow(/Row 2 has 3 values/);
			expect(() => parseBulkData("name,age\nJohn", [])).toThrow(/Row 2 has 1 value/);
		});

		it("should reject a quote that is never closed", () => {
			expect(() => parseBulkData('name,note\nJohn,"open', [])).toThrow(/closing quote/);
		});

		it("should handle quoted fields with delimiters", () => {
			const input =
				'name,description\nJohn,"lives in New York, USA"\nJane,"engineer, manager"';

			const result = parseBulkData(input, []);
			expect(result[0].description).toBe("lives in New York, USA");
		});

		it("should handle escaped quotes in CSV", () => {
			const input = 'name,quote\nJohn,"He said ""hello"""\nJane,"She said ""goodbye"""';
			const result = parseBulkData(input, []);
			expect(result[0].quote).toBe('He said "hello"');
		});

		it("should convert boolean strings", () => {
			const input = "name,active\nJohn,true\nJane,false";
			const result = parseBulkData(input, []);
			expect(result[0].active).toBe(true);
			expect(result[1].active).toBe(false);
		});

		it("should convert numeric strings", () => {
			const input = "name,age,score\nJohn,30,95.5\nJane,28,87.3";
			const result = parseBulkData(input, []);
			expect(result[0].age).toBe(30);
			expect(result[0].score).toBe(95.5);
		});

		it("should handle null values", () => {
			const input = "name,age\nJohn,30\nJane,null";
			const result = parseBulkData(input, []);
			expect(result[0].age).toBe(30);
			expect(result[1].age).toBeNull();
		});

		it("should handle empty values as null", () => {
			const input = "name,age,email\nJohn,30,john@example.com\nJane,,";
			const result = parseBulkData(input, []);
			expect(result[1].age).toBeNull();
			expect(result[1].email).toBeNull();
		});
	});

	describe("Data type conversion", () => {
		it("should convert JSON arrays in CSV", () => {
			const input = 'name,tags\nJohn,"[""a"",""b""]"';
			const result = parseBulkData(input, []);
			expect(result[0].tags).toEqual(["a", "b"]);
		});
	});

	describe("Edge cases", () => {
		it("should throw on empty input", () => {
			expect(() => parseBulkData("", [])).toThrow();
		});

		// Trimming the input took the last row's trailing tab, so its empty last cell was missing.
		it("keeps an empty last cell of spreadsheet text as NULL", () => {
			expect(parseBulkData("id\tnote\n1\t\n", [])).toEqual([{ id: 1, note: null }]);
		});

		it("should handle whitespace", () => {
			const input = "  name , age  \n  John , 30  ";
			const result = parseBulkData(input, []);
			expect(result[0].name).toBe("John");
			expect(result[0].age).toBe(30);
		});

		it("should split on the header's delimiter when a field holds another", () => {
			const input = "name,note\nJohn,a\tb\tc\td";
			const result = parseBulkData(input, []);
			expect(result).toEqual([{ name: "John", note: "a\tb\tc\td" }]);
		});
	});

	describe("CSV delimiters and rows", () => {
		it("should detect semicolon as delimiter", () => {
			const input = "name;age\nJohn;30";
			const result = parseBulkData(input, []);
			expect(result).toEqual([{ name: "John", age: 30 }]);
		});

		it("keeps a number that would lose digits as text", () => {
			const result = parseBulkData("id,big\n1,9007199254740993", []);
			expect(result).toEqual([{ id: 1, big: "9007199254740993" }]);
		});

		it("should keep leading-zero strings as strings, not numbers", () => {
			const input = "name,code\nJohn,007";
			const result = parseBulkData(input, []);
			expect(result[0].code).toBe("007");
		});

		it("should throw when only a header row is present (no data rows)", () => {
			expect(() => parseBulkData("name,age", [])).toThrow(/No records/);
		});

		it("should ignore blank lines between data rows", () => {
			const input = "name,age\nJohn,30\n\nJane,28\n";
			const result = parseBulkData(input, []);
			expect(result).toHaveLength(2);
			expect(result[1]).toEqual({ name: "Jane", age: 28 });
		});

		it("should keep a row holding only a quoted empty field", () => {
			expect(parseBulkData('note\n""\nkept', [])).toEqual([{ note: null }, { note: "kept" }]);
			expect(parseBulkData('note\n""', [])).toEqual([{ note: null }]);
		});
	});

	// Guessing a type from the text alone turned a text column's "1.50" into 1.5 and its "true"
	// into a boolean.
	describe("CSV values of the table's columns", () => {
		const cols = [column("code"), column("qty", { dataType: "number", dataTypeLabel: "int" })];

		it("reads each value as its column takes it", () => {
			expect(parseBulkData("code,qty\n1.50,2\ntrue,3", cols)).toEqual([
				{ code: "1.50", qty: 2 },
				{ code: "true", qty: 3 },
			]);
		});

		it("names the row and column of a value its column cannot take", () => {
			expect(() => parseBulkData("code,qty\nA,many", cols)).toThrow(
				'Row 2, column "qty": Not a number',
			);
		});
	});
});
