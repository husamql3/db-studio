import { describe, expect, it } from "vitest";
import { diffTableRows } from "./table-diff";

const byId = ["id"];

describe("diffTableRows", () => {
	it("returns no changes when previous rows are undefined or null", () => {
		const result = diffTableRows(null, [{ id: 1, name: "Alice" }], byId);
		expect(result).toEqual({
			hasVisibleChanges: false,
			insertedRowIds: [],
			changedCellKeys: [],
		});
	});

	it("returns no changes when rows are identical", () => {
		const rows = [
			{ id: 1, name: "Alice", age: 30 },
			{ id: 2, name: "Bob", age: 25 },
		];

		const result = diffTableRows(rows, rows, byId);
		expect(result.hasVisibleChanges).toBe(false);
		expect(result.insertedRowIds).toHaveLength(0);
		expect(result.changedCellKeys).toHaveLength(0);
	});

	it("detects newly inserted rows", () => {
		const prev = [{ id: 1, name: "Alice" }];

		const next = [
			{ id: 1, name: "Alice" },
			{ id: 2, name: "Bob" },
		];

		const result = diffTableRows(prev, next, byId);
		expect(result.hasVisibleChanges).toBe(true);
		expect(result.insertedRowIds).toEqual(["[2]"]);
		expect(result.changedCellKeys).toHaveLength(0);
	});

	it("detects updated cells in existing rows", () => {
		const prev = [
			{ id: 1, name: "Alice", status: "offline" },
			{ id: 2, name: "Bob", status: "online" },
		];

		const next = [
			{ id: 1, name: "Alice", status: "online" },
			{ id: 2, name: "Bob", status: "online" },
		];

		const result = diffTableRows(prev, next, byId);
		expect(result.hasVisibleChanges).toBe(true);
		expect(result.insertedRowIds).toHaveLength(0);
		expect(result.changedCellKeys).toEqual(["[1]:status"]);
	});

	it("detects deleted rows", () => {
		const prev = [
			{ id: 1, name: "Alice" },
			{ id: 2, name: "Bob" },
		];

		const next = [{ id: 1, name: "Alice" }];
		const result = diffTableRows(prev, next, byId);
		expect(result.hasVisibleChanges).toBe(true);
		expect(result.insertedRowIds).toHaveLength(0);
	});

	it("detects reordered rows", () => {
		const prev = [
			{ id: 1, name: "Alice" },
			{ id: 2, name: "Bob" },
		];

		const next = [
			{ id: 2, name: "Bob" },
			{ id: 1, name: "Alice" },
		];

		const result = diffTableRows(prev, next, byId);
		expect(result.hasVisibleChanges).toBe(true);
	});

	it("handles composite primary keys accurately", () => {
		const pk = ["dept", "empId"];
		const prev = [{ dept: "eng", empId: 10, title: "Junior" }];

		const next = [
			{ dept: "eng", empId: 10, title: "Senior" },
			{ dept: "sales", empId: 20, title: "Lead" },
		];

		const result = diffTableRows(prev, next, pk);
		expect(result.hasVisibleChanges).toBe(true);
		expect(result.insertedRowIds).toEqual(['["sales",20]']);
		expect(result.changedCellKeys).toEqual(['["eng",10]:title']);
	});
});
