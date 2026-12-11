import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
	createMemoryHistory,
	createRootRoute,
	createRouter,
	RouterProvider,
} from "@tanstack/react-router";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { rootApi } from "@/shared/api/client";
import { useDatabaseStore } from "@/stores/database.store";
import { useOverlayStore } from "@/stores/overlay.store";
import { fakeServer } from "../../../tests/api";
import { connectTo } from "../../../tests/connection";
import { CommandPalette } from "./command-palette";

/*
 * Failure modes:
 * - Switching between all commands and the table search leaves focus off the search box, so
 *   the next keystrokes go nowhere.
 */

const renderPalette = () => {
	const rootRoute = createRootRoute({ component: CommandPalette });
	const router = createRouter({ routeTree: rootRoute, history: createMemoryHistory() });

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
		useOverlayStore.setState({ openOverlays: ["command-palette.root"] });
		fakeServer(
			{
				"GET /connections": {
					data: {
						data: {
							connections: [],
							active: {
								id: null,
								connectionId: "test-connection",
								dbType: "pg",
								readOnly: false,
							},
						},
					},
				},
			},
			rootApi,
		);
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
