import { describe, expect, it } from "vitest";
import { column } from "../../../../tests/column";
import { rowKey, rowKeyColumns } from "./row-identity";

// rowKey names a row across polls and drafts. Failure modes: two rows get one key (a composite
// key part dropped, or joined so "a::b"+"c" equals "a"+"b::c"), or one row gets two keys because
// a non-key column changed. rowKeyColumns must name what the server matches a row on.
describe("rowKey", () => {
	it("keeps a row's key when its other columns change", () => {
		expect(rowKey({ email: "a@x.io", name: "Alice" }, ["email"])).toBe(
			rowKey({ email: "a@x.io", name: "Alicia" }, ["email"]),
		);
	});

	it("tells apart rows that differ in any column of a composite key", () => {
		const pk = ["orgId", "userId"];
		expect(rowKey({ orgId: "org-1", userId: "usr-2" }, pk)).not.toBe(
			rowKey({ orgId: "org-1", userId: "usr-3" }, pk),
		);
	});

	it("distinguishes composite keys containing delimiter characters", () => {
		const pk = ["part1", "part2"];
		expect(rowKey({ part1: "a::b", part2: "c" }, pk)).not.toBe(
			rowKey({ part1: "a", part2: "b::c" }, pk),
		);
	});

	it("tells apart a key of 1 and a key of '1'", () => {
		expect(rowKey({ _id: 1 }, ["_id"])).not.toBe(rowKey({ _id: "1" }, ["_id"]));
	});

	it("tells apart keyless rows by their content", () => {
		expect(rowKey({ key: "a" }, [])).not.toBe(rowKey({ key: "b" }, []));
	});
});

describe("rowKeyColumns", () => {
	it("names every column of a composite primary key", () => {
		expect(
			rowKeyColumns([
				column("id"),
				column("tenant_id", { isPrimaryKey: true }),
				column("user_id", { isPrimaryKey: true }),
			]),
		).toEqual(["tenant_id", "user_id"]);
	});

	it("falls back to an id column, and to none", () => {
		expect(rowKeyColumns([column("name"), column("id")])).toEqual(["id"]);
		expect(rowKeyColumns([column("name")])).toEqual([]);
	});
});
