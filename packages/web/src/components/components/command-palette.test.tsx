import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
	createMemoryHistory,
	createRootRoute,
	createRoute,
	createRouter,
	RouterProvider,
} from "@tanstack/react-router";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { useDatabaseStore } from "@/stores/database.store";
import { useOverlayStore } from "@/stores/overlay.store";
import { fakeServer } from "../../../tests/api";
import { connectTo } from "../../../tests/connection";
import { CommandPalette } from "./command-palette";

/*
 * Failure modes:
 * - Switching between all commands and the table search leaves focus off the search box, so
 *   the next keystrokes go nowhere.
 * - A command offers a change the open table's screen refuses (a read-only connection), so the
 *   user fills in a form the database then rejects.
 */

const renderPalette = (url = "/") => {
	const rootRoute = createRootRoute({ component: CommandPalette });
	const tableRoute = createRoute({ getParentRoute: () => rootRoute, path: "/table/$table" });

	const router = createRouter({
		routeTree: rootRoute.addChildren([tableRoute]),
		history: createMemoryHistory({ initialEntries: [url] }),
	});

	render(
		<QueryClientProvider client={new QueryClient()}>
			<RouterProvider router={router} />
		</QueryClientProvider>,
	);
};

describe("CommandPalette search modes", () => {
	beforeEach(() => {
		connectTo("pg");
		useDatabaseStore.setState({ selectedDatabase: "shop" });
		useOverlayStore.setState({ openOverlays: ["command-palette.dialog"] });
		fakeServer({ "GET /tables": { data: { data: [{ tableName: "orders", rowCount: 1 }] } } });
	});

	it("keeps typing in the search box when entering and leaving the table search", async () => {
		const user = userEvent.setup();
		renderPalette();

		await user.click(await screen.findByText("Search Tables"));
		await user.keyboard("ord");

		expect(screen.getByRole("combobox")).toHaveValue("ord");

		await user.click(screen.getByRole("button", { name: "Back to all commands" }));
		await user.keyboard("go");

		expect(screen.getByRole("combobox")).toHaveValue("go");
	});
});

describe("CommandPalette on a read-only connection", () => {
	beforeEach(() => {
		connectTo("pg", true);
		useDatabaseStore.setState({ selectedDatabase: "shop" });
		useOverlayStore.setState({ openOverlays: ["command-palette.dialog"] });
		fakeServer({ "GET /tables": { data: { data: [{ tableName: "orders", rowCount: 1 }] } } });
	});

	it("offers no change to the open table, saying why", async () => {
		renderPalette("/table/orders");

		for (const name of ["Add New Row", "Bulk Insert Records", "Add Column", "Create Index"]) {
			const command = (await screen.findByText(name)).closest("[cmdk-item]");

			expect(command).toHaveAttribute("aria-disabled", "true");
			expect(command).toHaveTextContent("This connection is read-only");
		}
	});
});
