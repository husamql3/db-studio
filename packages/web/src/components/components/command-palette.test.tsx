import type {
	ConnectionSummarySchemaType,
	ConnectionsStateSchemaType,
} from "@db-studio/shared/types";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getConnectionId, rootApi, setConnectionId } from "@/shared/api";
import { useDatabaseStore } from "@/stores/database.store";
import { useOverlayStore } from "@/stores/overlay.store";
import { fakeServer } from "../../../tests/api";
import { CommandPalette } from "./command-palette";

const navigate = vi.hoisted(() => vi.fn());

vi.mock("@tanstack/react-router", () => ({
	Link: ({ children }: { children: ReactNode }) => <a href="/">{children}</a>,
	useNavigate: () => navigate,
	useLocation: () => ({ pathname: "/table" }),
	useParams: () => ({}),
	useSearch: () => ({}),
}));

vi.mock("@/lib/logger", () => ({
	logger: { request: vi.fn(), response: vi.fn(), error: vi.fn() },
}));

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
});

const pg = connection("pg", "local", "postgres://u:••••@127.0.0.1:5432/shop");
const appA = connection("app-a", "dev.sqlite", "sqlite:///work/app-a/dev.sqlite");
const appB = connection("app-b", "dev.sqlite", "sqlite:///work/app-b/dev.sqlite");

const renderPalette = () => {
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

	// The engine's routes (the tables list) answer 404, so nothing reaches the network.
	fakeServer({});

	const queryClient = new QueryClient({
		defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
	});

	render(
		<QueryClientProvider client={queryClient}>
			<CommandPalette />
		</QueryClientProvider>,
	);

	return sent;
};

const option = (name: RegExp) => screen.findByRole("option", { name });

describe("CommandPalette connections and databases", () => {
	beforeEach(() => {
		setConnectionId("tab-pg");
		useDatabaseStore.setState({ dbType: "pg", selectedDatabase: "shop" });
		useOverlayStore.getState().openOverlay("command-palette.root");
		vi.spyOn(window, "open").mockReturnValue(null);
	});

	afterEach(() => {
		useOverlayStore.getState().closeOverlay("command-palette.root");
		vi.restoreAllMocks();
		navigate.mockClear();
	});

	it("lists saved connections, telling same-named ones apart, and marks the open one", async () => {
		renderPalette();

		expect(await option(/Switch to local.*Current/)).toBeInTheDocument();
		expect(await option(/Switch to dev\.sqlite.*…\/app-a\/dev\.sqlite/)).toBeInTheDocument();
		expect(await option(/Switch to dev\.sqlite.*…\/app-b\/dev\.sqlite/)).toBeInTheDocument();
	});

	it("switches this tab to the chosen saved connection", async () => {
		const sent = renderPalette();

		await userEvent.click(await option(/…\/app-b\/dev\.sqlite/));

		await waitFor(() => expect(getConnectionId()).toBe("tab-app-b"));
		expect(sent.filter((r) => r.method === "POST").map((r) => r.url)).toEqual([
			"/connections/app-b/connect",
		]);
	});

	it("opens a saved connection in a new tab from its button, leaving this tab alone", async () => {
		const sent = renderPalette();

		const item = await option(/…\/app-a\/dev\.sqlite/);
		await userEvent.click(within(item).getByRole("button", { name: /new tab/ }));

		expect(window.open).toHaveBeenCalledWith("/connect?open=app-a", "_blank", "noopener");
		expect(sent.some((r) => r.method === "POST")).toBe(false);
		expect(getConnectionId()).toBe("tab-pg");
	});

	it("opens the highlighted saved connection in a new tab on Cmd+Enter", async () => {
		renderPalette();

		// cmdk highlights the item under the pointer; focus stays in the search field.
		await userEvent.hover(await option(/…\/app-b\/dev\.sqlite/));
		expect(await option(/…\/app-b\/dev\.sqlite/)).toHaveAttribute("aria-selected", "true");
		screen.getByRole("combobox").focus();
		await userEvent.keyboard("{Meta>}{Enter}{/Meta}");

		expect(window.open).toHaveBeenCalledWith("/connect?open=app-b", "_blank", "noopener");
		expect(getConnectionId()).toBe("tab-pg");
	});

	it("goes to the Connect page from Manage Connections", async () => {
		renderPalette();

		await userEvent.click(await option(/Manage Connections/));

		expect(navigate).toHaveBeenCalledWith({ to: "/connect" });
	});

	it("switches to another database of the connection and opens its home", async () => {
		renderPalette();

		expect(await option(/Switch database: shop.*Current/)).toBeInTheDocument();
		await userEvent.click(await option(/Switch database: analytics/));

		expect(useDatabaseStore.getState().selectedDatabase).toBe("analytics");
		expect(navigate).toHaveBeenCalledWith({ to: "/table", search: {} });
	});
});

describe("CommandPalette schema visualizer", () => {
	beforeEach(() => {
		setConnectionId("tab-pg");
		useOverlayStore.getState().openOverlay("command-palette.root");
	});

	afterEach(() => {
		useOverlayStore.getState().closeOverlay("command-palette.root");
		vi.restoreAllMocks();
		navigate.mockClear();
	});

	it("opens the schema visualizer", async () => {
		useDatabaseStore.setState({ selectedDatabase: "shop", dbType: "pg" });
		renderPalette();

		await userEvent.keyboard("erd");
		await userEvent.click(await option(/Go to Schema Visualizer/));

		expect(navigate).toHaveBeenCalledWith({ to: "/visualizer" });
		expect(useOverlayStore.getState().openOverlays).not.toContain("command-palette.root");
	});

	it("offers no visualizer on a key-value engine", async () => {
		useDatabaseStore.setState({ selectedDatabase: "0", dbType: "redis" });
		renderPalette();

		expect(await option(/Go to Query Runner/)).toBeInTheDocument();
		expect(
			screen.queryByRole("option", { name: /Go to Schema Visualizer/ }),
		).not.toBeInTheDocument();
	});
});
