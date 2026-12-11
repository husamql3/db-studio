/**
 * Failure mode: filters from a hand-edited or stale link that are no filter list reach the grid
 * and the server as they are.
 */
import { renderHook } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { useGridPage } from "./use-grid-url";

const pageFor = (searchParams: Record<string, string>) =>
	renderHook(() => useGridPage("users", undefined), {
		wrapper: ({ children }: { children: ReactNode }) => (
			<NuqsTestingAdapter searchParams={searchParams}>{children}</NuqsTestingAdapter>
		),
	}).result.current;

describe("useGridPage", () => {
	it("reads the filters of a link", () => {
		const filters = [{ columnName: "age", operator: ">", value: "30" }];

		expect(pageFor({ filters: JSON.stringify(filters) }).filters).toEqual(filters);
	});

	it("reads filters that are no filter list as none", () => {
		expect(pageFor({ filters: '{"columnName":"age"}' }).filters).toEqual([]);
		expect(pageFor({ filters: '[{"column":"age"}]' }).filters).toEqual([]);
	});
});
