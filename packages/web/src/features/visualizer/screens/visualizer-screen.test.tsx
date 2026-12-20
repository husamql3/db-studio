import type { ColumnInfoSchemaType } from "@db-studio/shared/types";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NuqsTestingAdapter, type UrlUpdateEvent } from "nuqs/adapters/testing";
import type { ReactNode } from "react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { SchemaGraphTable } from "@/shared/api";
import { tableKeys } from "@/shared/query/keys";
import { useDatabaseStore } from "@/stores/database.store";
import { connectTo } from "../../../../tests/connection";
import { VisualizerScreen } from "./visualizer-screen";

/*
 * Failure modes:
 * - A multi-schema database has no way to narrow the canvas, so every schema's tables crowd it.
 * - Picking a schema keeps another schema's tables, or an edge into one, on the canvas.
 * - The search picks a different table than the highlighted match, or only filters the list
 *   without focusing the table it picked.
 * - Enter on a focused table opens another table, or loses its schema (same-named tables in
 *   two schemas); Escape leaves the table focused.
 */

const navigate = vi.hoisted(() => vi.fn());

vi.mock("@tanstack/react-router", async (importOriginal) => ({
	...(await importOriginal<typeof import("@tanstack/react-router")>()),
	useNavigate: () => navigate,
	Link: ({ children }: { children: ReactNode }) => <a href="/">{children}</a>,
}));

const column = (
	columnName: string,
	reference?: { referencedTable: string; referencedSchema: string },
): ColumnInfoSchemaType => ({
	columnName,
	dataType: "number",
	dataTypeLabel: "int",
	isNullable: false,
	columnDefault: null,
	isPrimaryKey: !reference,
	isForeignKey: !!reference,
	referencedTable: reference?.referencedTable ?? null,
	referencedColumn: reference ? "id" : null,
	enumValues: null,
	referencedSchema: reference?.referencedSchema,
});

const table = (
	schemaName: string,
	tableName: string,
	columns: ColumnInfoSchemaType[],
): SchemaGraphTable => ({ schemaName, tableName, rowCount: 0, columns });

const TABLES = [
	table("hr", "departments", [column("id")]),
	table("hr", "employees", [
		column("id"),
		column("department_id", { referencedTable: "departments", referencedSchema: "hr" }),
	]),
	table("public", "projects", [column("id")]),
	table("public", "contributions", [
		column("id"),
		column("project_id", { referencedTable: "projects", referencedSchema: "public" }),
	]),
];

const renderScreen = (searchParams: Record<string, string> = {}) => {
	const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
	client.setQueryData(tableKeys.graph("shop"), { data: { data: TABLES } });
	const onUrlUpdate = vi.fn<(event: UrlUpdateEvent) => void>();

	const view = render(
		<QueryClientProvider client={client}>
			<NuqsTestingAdapter
				searchParams={searchParams}
				onUrlUpdate={onUrlUpdate}
				hasMemory
			>
				<div style={{ width: 1200, height: 800 }}>
					<VisualizerScreen />
				</div>
			</NuqsTestingAdapter>
		</QueryClientProvider>,
	);

	const nodeIds = () =>
		[...view.container.querySelectorAll<HTMLElement>(".react-flow__node")]
			.map((node) => node.dataset.id)
			.sort();

	const node = (id: string) =>
		view.container.querySelector<HTMLElement>(`.react-flow__node[data-id="${id}"]`);

	const edgeIds = () =>
		[...view.container.querySelectorAll<HTMLElement>(".react-flow__edge")]
			.map((edge) => edge.dataset.id)
			.sort();

	const lastParam = (key: string) => onUrlUpdate.mock.lastCall?.[0].searchParams.get(key);

	return { nodeIds, edgeIds, node, lastParam };
};

// happy-dom lays nothing out and never reports a resize; React Flow draws an edge only once
// both of its nodes have been measured.
beforeAll(() => {
	for (const prop of ["offsetWidth", "offsetHeight"] as const) {
		Object.defineProperty(HTMLElement.prototype, prop, { configurable: true, get: () => 100 });
	}

	vi.stubGlobal(
		"ResizeObserver",
		class implements ResizeObserver {
			private readonly callback: ResizeObserverCallback;
			constructor(callback: ResizeObserverCallback) {
				this.callback = callback;
			}
			observe(target: Element) {
				const contentRect = { width: 100, height: 100 };
				// SAFETY: React Flow reads only the entry's target and size.
				this.callback([{ target, contentRect } as ResizeObserverEntry], this);
			}
			unobserve() {}
			disconnect() {}
		},
	);
});

describe("VisualizerScreen", () => {
	beforeEach(() => {
		connectTo("pg");
		useDatabaseStore.setState({ selectedDatabase: "shop" });
		navigate.mockClear();
	});

	it("narrows the canvas to the schema picked in the toolbar", async () => {
		const user = userEvent.setup();
		const { nodeIds, edgeIds, lastParam } = renderScreen();

		await waitFor(() =>
			expect(nodeIds()).toEqual([
				"hr.departments",
				"hr.employees",
				"public.contributions",
				"public.projects",
			]),
		);
		await waitFor(() =>
			expect(edgeIds()).toEqual([
				"hr.employees.department_id->hr.departments",
				"public.contributions.project_id->public.projects",
			]),
		);

		await user.click(screen.getByRole("combobox", { name: "Schema" }));
		await user.click(await screen.findByRole("option", { name: "hr" }));

		expect(lastParam("schema")).toBe("hr");
		await waitFor(() => expect(nodeIds()).toEqual(["hr.departments", "hr.employees"]));
		expect(edgeIds()).toEqual(["hr.employees.department_id->hr.departments"]);
	});

	it("focuses the table picked from the search", async () => {
		const user = userEvent.setup();
		const { node, lastParam } = renderScreen();
		await waitFor(() => expect(node("public.contributions")).not.toBeNull());

		await user.keyboard("/");
		const search = screen.getByRole("combobox", { name: "Search tables" });
		expect(search).toHaveFocus();

		await user.keyboard("o");
		const options = screen.getAllByRole("option").map((option) => option.textContent);
		expect(options).toEqual(["hr.employees", "public.projects", "public.contributions"]);

		await user.keyboard("{ArrowDown}{ArrowDown}{Enter}");

		expect(lastParam("table")).toBe("public.contributions");
		await waitFor(() =>
			expect(node("public.contributions")?.querySelector("[data-active]")).not.toBeNull(),
		);
		expect(node("hr.employees")?.querySelector("[data-active]")).toBeNull();
		expect(screen.queryByRole("option")).not.toBeInTheDocument();
	});

	it("opens the focused table with Enter and clears the focus with Escape", async () => {
		const { node, lastParam } = renderScreen({ table: "hr.employees" });
		await waitFor(() => expect(node("hr.employees")).not.toBeNull());

		fireEvent.keyDown(document.body, { key: "Enter", code: "Enter" });
		expect(navigate).toHaveBeenCalledWith({
			to: "/table/$table",
			params: { table: "employees" },
			search: { tableSchema: "hr" },
		});

		fireEvent.keyDown(document.body, { key: "Escape", code: "Escape" });
		await waitFor(() => expect(lastParam("table")).toBeNull());
	});
});
