/*
 * Failure modes:
 * - The database stops answering for a moment and the sidebar keeps showing the error until the
 *   page reloads: nothing in it asks for the tables again.
 * - A database that stopped answering (503) reads as a raw error instead of saying so.
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { expect, it, vi } from "vitest";
import { useDatabaseStore } from "@/stores/database.store";
import { fakeServer } from "../../../tests/api";
import { renderAtPath } from "../../../tests/router";
import { SidebarListTables } from "./sidebar-list-tables";

vi.mock("@/features/connections", () => ({
	READ_ONLY_REASON: "",
	useIsReadOnlyConnection: () => false,
}));

it("offers Retry when the database stops answering, and lists the tables once it is back", async () => {
	let databaseIsUp = false;

	fakeServer({
		"GET /tables": () =>
			databaseIsUp
				? { data: { data: [{ tableName: "orders", schemaName: "public", rowCount: 3 }] } }
				: { status: 503, data: { error: "The database did not respond" } },
	});

	useDatabaseStore.setState({ selectedDatabase: "shop", dbType: "pg" });
	renderAtPath(
		<QueryClientProvider
			client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
		>
			<NuqsTestingAdapter>
				<SidebarListTables />
			</NuqsTestingAdapter>
		</QueryClientProvider>,
	);

	expect(await screen.findByText("Database unreachable")).toBeInTheDocument();
	expect(screen.getByText("The database did not respond")).toBeInTheDocument();

	databaseIsUp = true;
	await userEvent.click(screen.getByRole("button", { name: "Retry" }));

	expect(await screen.findByRole("link", { name: /orders/ })).toBeInTheDocument();
});
