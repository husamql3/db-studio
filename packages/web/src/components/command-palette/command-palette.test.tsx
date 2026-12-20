import type {
	ConnectionSummarySchemaType,
	ConnectionsStateSchemaType,
} from "@db-studio/shared/types";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
	createMemoryHistory,
	createRootRoute,
	createRoute,
	createRouter,
	RouterProvider,
} from "@tanstack/react-router";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getActiveConnection, rootApi } from "@/shared/api";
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
 * - Same-named saved connections look alike, or picking one changes the wrong tab.
 * - A command goes to the wrong page, or offers a page the engine does not have.
 */

const connection = (
	id: string,
	name: string,
	maskedUrl: string,
): ConnectionSummarySchemaType => ({
	id,
	name,
	maskedUrl,
	color: null,
	readOnly: false,
	lastUsedAt: 1,
	dbType: maskedUrl.startsWith("sqlite") ? "sqlite" : "pg",
	isSample: false,
});

const pg = connection("pg", "local", "postgres://u:••••@127.0.0.1:5432/shop");
const appA = connection("app-a", "dev.sqlite", "sqlite:///work/app-a/dev.sqlite");
const appB = connection("app-b", "dev.sqlite", "sqlite:///work/app-b/dev.sqlite");

/** The palette over the page at `url`; returns the router and the requests sent outside an engine. */
const renderPalette = (url = "/") => {
	const state: ConnectionsStateSchemaType = {
		connections: [pg, appA, appB],
		active: { id: pg.id, dbType: "pg", connectionId: "tab-pg", readOnly: false },
		startupFailure: null,
	};

	const switched: ConnectionsStateSchemaType = {
		...state,
		active: { id: appB.id, dbType: "sqlite", connectionId: "tab-app-b", readOnly: false },
	};

	const sent = fakeServer(
		{
			"GET /connections": { data: { data: state } },
			"POST /connections/app-b/connect": { data: { data: switched } },
			"GET /databases": {
				data: {
					data: {
						dbType: "pg",
						databases: [
							{ name: "shop", size: "1 MB", owner: "u", encoding: "UTF8" },
							{ name: "analytics", size: "1 MB", owner: "u", encoding: "UTF8" },
						],
					},
				},
			},
		},
		rootApi,
	);

	fakeServer({ "GET /tables": { data: { data: [{ tableName: "orders", rowCount: 1 }] } } });

	const rootRoute = createRootRoute({ component: CommandPalette });

	const router = createRouter({
		routeTree: rootRoute.addChildren(
			["/table", "/table/$table", "/connect", "/visualizer"].map((path) =>
				createRoute({ getParentRoute: () => rootRoute, path }),
			),
		),
		history: createMemoryHistory({ initialEntries: [url] }),
	});

	const queryClient = new QueryClient({
		defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
	});

	render(
		<QueryClientProvider client={queryClient}>
			<RouterProvider router={router} />
		</QueryClientProvider>,
	);

	return { router, sent };
};

const option = (name: RegExp) => screen.findByRole("option", { name });

beforeEach(() => {
	connectTo("pg", false, pg.id);
	useDatabaseStore.setState({ selectedDatabase: "shop" });
	useOverlayStore.setState({ openOverlays: ["command-palette.dialog"] });
	vi.spyOn(window, "open").mockReturnValue(null);
});

afterEach(() => {
	vi.restoreAllMocks();
});

describe("CommandPalette search modes", () => {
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
	it("offers no change to the open table, saying why", async () => {
		connectTo("pg", true);
		renderPalette("/table/orders");

		for (const name of ["Add New Row", "Bulk Insert Records", "Add Column", "Create Index"]) {
			const command = (await screen.findByText(name)).closest("[cmdk-item]");

			expect(command).toHaveAttribute("aria-disabled", "true");
			expect(command).toHaveTextContent("This connection is read-only");
		}
	});
});

describe("CommandPalette connections and databases", () => {
	it("lists saved connections, telling same-named ones apart, and marks the open one", async () => {
		renderPalette();

		expect(await option(/Switch to local.*Current/)).toBeInTheDocument();
		expect(await option(/Switch to dev\.sqlite.*…\/app-a\/dev\.sqlite/)).toBeInTheDocument();
		expect(await option(/Switch to dev\.sqlite.*…\/app-b\/dev\.sqlite/)).toBeInTheDocument();
	});

	it("switches this tab to the chosen saved connection", async () => {
		const { sent } = renderPalette();

		await userEvent.click(await option(/…\/app-b\/dev\.sqlite/));

		await waitFor(() => expect(getActiveConnection()?.connectionId).toBe("tab-app-b"));
		expect(sent.filter((r) => r.method === "POST").map((r) => r.url)).toEqual([
			"/connections/app-b/connect",
		]);
	});

	it("opens a saved connection in a new tab from its button, leaving this tab alone", async () => {
		const { sent } = renderPalette();
		const before = getActiveConnection();

		const item = await option(/…\/app-a\/dev\.sqlite/);
		await userEvent.click(within(item).getByRole("button", { name: /new tab/ }));

		expect(window.open).toHaveBeenCalledWith("/connect?open=app-a", "_blank", "noopener");
		expect(sent.some((r) => r.method === "POST")).toBe(false);
		expect(getActiveConnection()).toEqual(before);
	});

	it("opens the highlighted saved connection in a new tab on Cmd+Enter", async () => {
		renderPalette();
		const before = getActiveConnection();

		// cmdk highlights the item under the pointer; focus stays in the search field.
		await userEvent.hover(await option(/…\/app-b\/dev\.sqlite/));
		expect(await option(/…\/app-b\/dev\.sqlite/)).toHaveAttribute("aria-selected", "true");
		screen.getByRole("combobox").focus();
		await userEvent.keyboard("{Meta>}{Enter}{/Meta}");

		expect(window.open).toHaveBeenCalledWith("/connect?open=app-b", "_blank", "noopener");
		expect(getActiveConnection()).toEqual(before);
	});

	it("goes to the Connect page from Manage Connections", async () => {
		const { router } = renderPalette();

		await userEvent.click(await option(/Manage Connections/));

		await waitFor(() => expect(router.state.location.pathname).toBe("/connect"));
	});

	it("switches to another database of the connection and opens its home", async () => {
		const { router } = renderPalette("/table/orders?sort=total");

		expect(await option(/Switch database: shop.*Current/)).toBeInTheDocument();
		await userEvent.click(await option(/Switch database: analytics/));

		expect(useDatabaseStore.getState().selectedDatabase).toBe("analytics");
		await waitFor(() => expect(router.state.location.href).toBe("/table"));
	});
});

describe("CommandPalette schema visualizer", () => {
	it("opens the schema visualizer", async () => {
		const { router } = renderPalette();
		await screen.findByRole("combobox");

		await userEvent.keyboard("erd");
		await userEvent.click(await option(/Go to Visualizer/));

		await waitFor(() => expect(router.state.location.pathname).toBe("/visualizer"));
		expect(useOverlayStore.getState().openOverlays).not.toContain("command-palette.dialog");
	});

	it("offers no visualizer on a key-value engine", async () => {
		connectTo("redis");
		useDatabaseStore.setState({ selectedDatabase: "0" });
		renderPalette();

		expect(await option(/Go to Query Runner/)).toBeInTheDocument();
		expect(screen.queryByRole("option", { name: /Go to Visualizer/ })).not.toBeInTheDocument();
	});
});
