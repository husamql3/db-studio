import type { ColumnInfoSchemaType } from "@db-studio/shared/types";
import { TooltipProvider } from "@db-studio/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { describe, expect, it, vi } from "vitest";
import { useDatabaseStore } from "@/stores/database.store";
import { useOverlayStore } from "@/stores/overlay.store";
import { fakeServer, type SentRequest } from "../../../../tests/api";
import { column } from "../../../../tests/column";
import { connectTo } from "../../../../tests/connection";
import { AddRecordForm } from "./add-record-form";

vi.mock("@/hooks/use-table-schema-name", () => ({ useTableSchemaName: () => undefined }));

vi.mock("@/lib/logger", () => ({
	logger: { request: vi.fn(), response: vi.fn(), error: vi.fn() },
}));

/** Opens the add-record form of `users` with `cols`; returns the requests sent. */
const openForm = (cols: ColumnInfoSchemaType[]) => {
	useDatabaseStore.setState({ selectedDatabase: "shop" });
	connectTo("pg");

	const sent = fakeServer({
		"GET /tables/users/columns": { data: { data: cols } },
		"POST /records": { data: { data: "Record inserted" } },
	});

	useOverlayStore.setState({ openOverlays: [] });
	useOverlayStore.getState().openOverlay("records.add-record");

	const queryClient = new QueryClient({
		defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
	});

	render(
		<NuqsTestingAdapter>
			<QueryClientProvider client={queryClient}>
				<TooltipProvider>
					<AddRecordForm tableName="users" />
				</TooltipProvider>
			</QueryClientProvider>
		</NuqsTestingAdapter>,
	);

	return sent;
};

const created = async (sent: SentRequest[]) => {
	await waitFor(() =>
		expect(sent.filter((request) => request.method === "POST")).toHaveLength(1),
	);

	return sent.find((request) => request.method === "POST")?.body;
};

describe("AddRecordForm", () => {
	// An emptied number field and the date picker's NULL preset both sent "", which a number or
	// date column rejects. A NOT NULL text column keeps "" as the empty string.
	it("creates emptied number and date fields as NULL and an emptied NOT NULL text field as empty", async () => {
		const sent = openForm([
			column("name", { isNullable: false }),
			column("age", { dataType: "number", dataTypeLabel: "int" }),
			column("created", { dataType: "date", dataTypeLabel: "date" }),
		]);

		const user = userEvent.setup();
		const name = await screen.findByLabelText("name");
		await user.type(name, "x");
		await user.clear(name);
		const age = screen.getByLabelText("age");
		await user.type(age, "5");
		await user.clear(age);
		await user.click(screen.getByRole("button", { name: "Select a date" }));
		await user.click(await screen.findByRole("button", { name: "NULL" }));
		await user.keyboard("{Escape}");
		await user.click(screen.getByRole("button", { name: "Save" }));

		expect(await created(sent)).toEqual({
			tableName: "users",
			data: { name: "", age: null, created: null },
		});
	});

	// The server writes what it is sent; MongoDB would store the typed text as strings.
	it("creates typed numbers and booleans as numbers and booleans", async () => {
		const sent = openForm([
			column("age", { dataType: "number", dataTypeLabel: "int" }),
			column("active", { dataType: "boolean", dataTypeLabel: "boolean" }),
		]);

		const user = userEvent.setup();
		await user.type(await screen.findByLabelText("age"), "42");
		await user.click(screen.getByRole("combobox"));
		await user.click(await screen.findByRole("option", { name: "false" }));
		await user.click(screen.getByRole("button", { name: "Save" }));

		expect(await created(sent)).toEqual({
			tableName: "users",
			data: { age: 42, active: false },
		});
	});
});
