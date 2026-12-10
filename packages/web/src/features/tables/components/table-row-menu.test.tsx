// PostgreSQL DATE values arrive as local midnight serialized to UTC: east of UTC that is the
// previous day's ISO instant. Set before any Date is made.
process.env.TZ = "Europe/Istanbul";

/**
 * "Filter by this value" filters on the value of the cell it was opened on.
 * Failure modes:
 * - a DATE cell shown as 1994-04-19 arrives as "1994-04-18T21:00:00.000Z" and filters on that
 *   ISO text, which the database reads as 1994-04-18, so the row it came from drops out;
 * - a timestamp without a zone filters on the UTC instant, shifted from the wall-clock time the
 *   column stores by the browser's offset.
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { tableKeys } from "@/shared/query/keys";
import { useDatabaseStore } from "@/stores/database.store";
import { column } from "../../../../tests/column";
import { useTableFilters } from "../hooks/use-grid-page";
import { TableRowMenu } from "./table-row-menu";

vi.mock("@/hooks/use-table-schema-name", () => ({ useTableSchemaName: () => undefined }));

vi.mock("@/features/connections", () => ({ useIsReadOnlyConnection: () => false }));

const cols = [
	column("id", { dataType: "number", dataTypeLabel: "int", isPrimaryKey: true }),
	column("born", { dataType: "date", dataTypeLabel: "date" }),
	column("seen_at", { dataType: "date", dataTypeLabel: "timestamp" }),
];

const row = {
	id: 1,
	born: "1994-04-18T21:00:00.000Z",
	seen_at: "2026-03-01T11:30:00.000Z",
};

const AppliedFilters = () => <output>{JSON.stringify(useTableFilters().filters)}</output>;

const filterBy = async (columnId: string) => {
	const queryClient = new QueryClient({
		defaultOptions: { queries: { staleTime: Infinity } },
	});

	queryClient.setQueryData(tableKeys.columns("people", "prod", undefined), {
		data: { data: cols },
	});

	render(
		<QueryClientProvider client={queryClient}>
			<NuqsTestingAdapter hasMemory>
				<TableRowMenu
					tableName="people"
					row={row}
					columnId={columnId}
					onOpenChange={() => {}}
				>
					<div>cell</div>
				</TableRowMenu>
				<AppliedFilters />
			</NuqsTestingAdapter>
		</QueryClientProvider>,
	);

	fireEvent.contextMenu(screen.getByText("cell"));
	await userEvent.click(await screen.findByRole("menuitem", { name: "Filter by this value" }));

	return JSON.parse(screen.getByRole("status").textContent ?? "null");
};

describe("Filter by this value", () => {
	beforeEach(() => {
		useDatabaseStore.setState({ selectedDatabase: "prod", dbType: "pg" });
	});

	it("filters a DATE cell on the day the grid shows", async () => {
		expect(await filterBy("born")).toEqual([
			{ columnName: "born", operator: "=", value: "1994-04-19" },
		]);
	});

	it("filters a timestamp cell on its wall-clock time", async () => {
		expect(await filterBy("seen_at")).toEqual([
			{ columnName: "seen_at", operator: "=", value: "2026-03-01 14:30:00" },
		]);
	});
});
