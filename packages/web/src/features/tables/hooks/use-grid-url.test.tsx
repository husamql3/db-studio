/**
 * Failure modes: filters from a hand-edited or stale link that are no filter list reach the grid
 * and the server as they are; a link's sorted column is dropped or sorted the wrong way.
 */
import { renderHook } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { useGridPage } from "./use-grid-url";

const pageFor = (searchParams: Record<string, string>) =>
	renderHook(() => useGridPage({ tableName: "users", schemaName: undefined }), {
		wrapper: ({ children }: { children: ReactNode }) => (
			<NuqsTestingAdapter searchParams={searchParams}>{children}</NuqsTestingAdapter>
		),
	}).result.current;

describe("useGridPage", () => {
	it("reads the filters of a link", () => {
		const filters = [{ columnName: "age", operator: ">", value: "30" }];

		expect(pageFor({ filters: JSON.stringify(filters) }).filters).toEqual(filters);
	});

	it("reads the sorted column of a link as the page's one sort, ascending unless the link says", () => {
		expect(pageFor({ sort: "age", order: "desc" }).sorts).toEqual([
			{ columnName: "age", direction: "desc" },
		]);
		expect(pageFor({ sort: "age" }).sorts).toEqual([{ columnName: "age", direction: "asc" }]);
		expect(pageFor({ order: "desc" }).sorts).toEqual([]);
	});

	it("reads filters that are no filter list as none", () => {
		expect(pageFor({ filters: '{"columnName":"age"}' }).filters).toEqual([]);
		expect(pageFor({ filters: '[{"column":"age"}]' }).filters).toEqual([]);
	});
});
