import { EDITOR_LANGUAGES, type ExecuteQueryResult } from "@db-studio/shared/types";
import { TooltipProvider } from "@db-studio/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { type ReactElement, StrictMode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useQueriesStore } from "@/features/saved-queries";
import { tableKeys } from "@/shared/query/keys";
import { resetConnectionState } from "@/stores/connection-reset";
import { useDatabaseStore } from "@/stores/database.store";
import { openInRunner } from "@/stores/runner-request.store";
import { fakeServer, type SentRequest } from "../../../../tests/api";
import { connectTo } from "../../../../tests/connection";
import { giveElementsAViewport } from "../../../../tests/viewport";
import { QueryRunner } from "../components/query-runner";
import { useQueryHistoryStore } from "../stores/query-history.store";
import { RunnerScreen } from "./runner-screen";

/*
 * Failure modes:
 * - Leaving `/runner` (to look at a table) unmounts the screen and the unsaved scratchpad comes
 *   back as the placeholder.
 * - Typing in a saved query, or in the runner a routine opens, overwrites the scratchpad.
 * - Switching to another connection brings the old connection's scratchpad back.
 * - A query sent to run before the runner opened is not loaded, or runs twice.
 * - A query inserted into the open runner runs without being asked to.
 * - The runner a routine opens takes a query meant for the runner page, so the page never gets it.
 * - A result that carries rows and a `message` (MongoDB `count`, Redis string replies) shows
 *   only the message and hides the rows.
 * - A SQL read that matched nothing hides its column headers behind a bare "OK".
 * - After a failed run, the toolbar still shows the previous run's duration and row count.
 * - The scratchpad offers a Favorite button that does nothing.
 * - An untouched scratchpad opens on a comment that runs nothing, instead of a query on a real
 *   table.
 * - The tables arriving after the runner opened replace what the user already typed, or never
 *   replace the placeholder.
 * - The starter query replaces a restored draft, a saved query or a routine's query.
 * - A query that fails never reaches the history, so the user cannot get it back to fix it.
 * - The history records the row count or duration of another run.
 */

// Monaco does not run in happy-dom; a textarea stands in with the same props contract.
vi.mock("../components/code-editor", () => ({
	CodeEditor: ({
		initialQuery,
		onQueryChange,
	}: {
		initialQuery: string;
		onQueryChange: (query: string) => void;
	}) => (
		<textarea
			aria-label="Query editor"
			defaultValue={initialQuery}
			onChange={(event) => onQueryChange(event.target.value)}
		/>
	),
}));

vi.mock(import("@tanstack/react-router"), async (importOriginal) => ({
	...(await importOriginal()),
	useNavigate: () => vi.fn(),
}));

const result = (overrides: Partial<ExecuteQueryResult>): ExecuteQueryResult => ({
	columns: [],
	rows: [],
	rowCount: 0,
	duration: 1,
	...overrides,
});

const queryRequests = (sent: SentRequest[]) => sent.filter(({ url }) => url === "/query");

let queryClient: QueryClient;

const renderRunner = (ui: ReactElement = <RunnerScreen />) =>
	render(
		<StrictMode>
			<QueryClientProvider client={queryClient}>
				<NuqsTestingAdapter>
					<TooltipProvider>{ui}</TooltipProvider>
				</NuqsTestingAdapter>
			</QueryClientProvider>
		</StrictMode>,
	);

const editor = () => screen.findByLabelText<HTMLTextAreaElement>("Query editor");

const typeQuery = async (text: string) =>
	fireEvent.change(await editor(), { target: { value: text } });

const runQuery = async (text: string) => {
	await typeQuery(text);
	fireEvent.click(screen.getByRole("button", { name: "Run" }));
};

beforeEach(() => {
	giveElementsAViewport();
	resetConnectionState();
	sessionStorage.clear();
	queryClient = new QueryClient({
		defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
	});
});

describe("RunnerScreen scratchpad", () => {
	it("restores unsaved SQL after the screen unmounts and mounts again", async () => {
		const { unmount } = renderRunner();
		await typeQuery("SELECT email FROM customers");
		unmount();

		renderRunner();

		expect((await editor()).value).toBe("SELECT email FROM customers");
	});

	it("keeps the scratchpad when a saved query or a routine's runner is edited", async () => {
		const first = renderRunner();
		await typeQuery("SELECT 1");
		first.unmount();

		const queryId = useQueriesStore.getState().addQuery("SELECT * FROM orders");
		const saved = renderRunner(<RunnerScreen queryId={queryId} />);
		await typeQuery("SELECT * FROM orders WHERE total_cents > 0");
		saved.unmount();

		const routine = renderRunner(<QueryRunner initialQuery="CALL refresh_totals()" />);
		await typeQuery("CALL refresh_totals(1)");
		routine.unmount();

		renderRunner();

		expect((await editor()).value).toBe("SELECT 1");
	});

	it("starts from the placeholder after switching connection", async () => {
		const { unmount } = renderRunner();
		await typeQuery("SELECT email FROM customers");
		unmount();

		resetConnectionState();
		renderRunner();

		expect((await editor()).value).toBe(EDITOR_LANGUAGES.pgsql.placeholder);
	});
});

describe("RunnerScreen favorite", () => {
	it("offers Favorite only for a saved query, and marks it", async () => {
		const scratchpad = renderRunner();
		await editor();
		expect(
			screen.queryByRole("button", { name: "Favorite the query" }),
		).not.toBeInTheDocument();
		scratchpad.unmount();

		const queryId = useQueriesStore.getState().addQuery("SELECT * FROM orders");
		renderRunner(<RunnerScreen queryId={queryId} />);
		fireEvent.click(await screen.findByRole("button", { name: "Favorite the query" }));

		expect(useQueriesStore.getState().getQuery(queryId)?.isFavorite).toBe(true);
	});
});

describe("RunnerScreen with queries sent from elsewhere", () => {
	it("loads and runs, once, a query sent before the runner opened", async () => {
		const sent = fakeServer({ "POST /query": { data: { data: result({}) } } });
		openInRunner("SELECT 1;", { run: true });

		renderRunner();

		expect((await editor()).value).toBe("SELECT 1;");
		expect(await screen.findByText("0 rows returned")).toBeInTheDocument();
		expect(queryRequests(sent).map(({ body }) => body)).toEqual([{ query: "SELECT 1;" }]);
	});

	it("inserts a query into the open runner without running it", async () => {
		const sent = fakeServer({});
		renderRunner();
		await typeQuery("SELECT 'old';");

		act(() => openInRunner("SELECT 2;"));

		expect((await editor()).value).toBe("SELECT 2;");
		expect(queryRequests(sent)).toEqual([]);
	});

	it("leaves a query for the runner page when a routine's runner is open", async () => {
		const sent = fakeServer({});
		openInRunner("SELECT 3;", { run: true });

		const routine = renderRunner(<QueryRunner initialQuery="-- routine source" />);

		expect((await editor()).value).toBe("-- routine source");
		expect(queryRequests(sent)).toEqual([]);
		routine.unmount();

		renderRunner();

		expect((await editor()).value).toBe("SELECT 3;");
	});
});

describe("RunnerScreen results", () => {
	it("shows the rows of a MongoDB count instead of its OK message", async () => {
		fakeServer({
			"POST /query": {
				data: {
					data: result({
						columns: ["count"],
						rows: [{ count: 42 }],
						rowCount: 1,
						message: "OK",
					}),
				},
			},
		});
		renderRunner();

		await runQuery('{ "collection": "orders", "operation": "count" }');

		expect(await screen.findByText("count")).toBeInTheDocument();
		expect(screen.queryByText("OK")).not.toBeInTheDocument();
	});

	it("shows the column headers of a SQL read that matched nothing", async () => {
		fakeServer({
			"POST /query": { data: { data: result({ columns: ["id", "name"], message: "OK" }) } },
		});
		renderRunner();

		await runQuery("SELECT id, name FROM customers WHERE false");

		expect(await screen.findByText("name")).toBeInTheDocument();
		expect(screen.getByText("id")).toBeInTheDocument();
		expect(screen.getByText("0 rows returned")).toBeInTheDocument();
		expect(screen.queryByText("OK")).not.toBeInTheDocument();
	});

	it("drops the last run's duration and row count when the next run fails", async () => {
		const answers = [
			{
				data: {
					data: result({ columns: ["n"], rows: [{ n: 1 }], rowCount: 1, duration: 12.5 }),
				},
			},
			{ status: 400, data: { error: 'relation "nope" does not exist' } },
		];

		fakeServer({ "POST /query": () => answers.shift() ?? { status: 500, data: {} } });
		renderRunner();

		await runQuery("SELECT 1 AS n");
		expect(await screen.findByText("12.50ms")).toBeInTheDocument();

		await runQuery("SELECT * FROM nope");

		expect(await screen.findByRole("button", { name: "Suggest fix" })).toBeInTheDocument();
		expect(screen.queryByText("12.50ms")).not.toBeInTheDocument();
		expect(screen.queryByText("1 rows")).not.toBeInTheDocument();
	});
});

describe("RunnerScreen starter query", () => {
	const starter = 'SELECT * FROM "customers" LIMIT 50;\n';

	// React Query tells its observers on the next tick; wait for it so the screen has the tables.
	const loadTables = () =>
		act(async () => {
			queryClient.setQueryData(tableKeys.list("shop"), {
				data: {
					data: [
						{ tableName: "customers", rowCount: 3 },
						{ tableName: "orders", rowCount: 9 },
					],
				},
			});
			await new Promise((resolve) => setTimeout(resolve, 0));
		});

	beforeEach(() => {
		connectTo("sqlite");
		useDatabaseStore.setState({ selectedDatabase: "shop" });
		// The tables arrive only when a test puts them in the cache.
		fakeServer({ "GET /tables": () => new Promise(() => {}) });
		queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
	});

	it("opens an untouched scratchpad on the first table", async () => {
		await loadTables();
		renderRunner();

		expect((await editor()).value).toBe(starter);
	});

	it("swaps the placeholder for the starter when the tables load later", async () => {
		renderRunner();
		expect((await editor()).value).toBe(EDITOR_LANGUAGES.pgsql.placeholder);

		await loadTables();

		expect((await editor()).value).toBe(starter);
	});

	it("keeps what the user typed before the tables loaded", async () => {
		renderRunner();
		await typeQuery("SELECT 1");

		await loadTables();

		expect((await editor()).value).toBe("SELECT 1");
	});

	it("keeps a restored draft, a saved query and a routine's query", async () => {
		await loadTables();
		const first = renderRunner();
		await typeQuery("SELECT email FROM customers");
		first.unmount();

		const restored = renderRunner();
		expect((await editor()).value).toBe("SELECT email FROM customers");
		restored.unmount();

		const queryId = useQueriesStore.getState().addQuery("SELECT * FROM orders");
		const saved = renderRunner(<RunnerScreen queryId={queryId} />);
		expect((await editor()).value).toBe("SELECT * FROM orders");
		saved.unmount();

		renderRunner(<QueryRunner initialQuery="SELECT 2" />);
		expect((await editor()).value).toBe("SELECT 2");
	});
});

describe("RunnerScreen execution history", () => {
	beforeEach(() => {
		useQueryHistoryStore.setState({ entries: [] });
	});

	it("records a successful run with its row count and duration", async () => {
		fakeServer({
			"POST /query": {
				data: {
					data: result({
						columns: ["id"],
						rows: [{ id: 1 }, { id: 2 }],
						rowCount: 2,
						duration: 4.5,
					}),
				},
			},
		});
		renderRunner();

		await runQuery("SELECT id FROM customers;");

		await vi.waitFor(() =>
			expect(useQueryHistoryStore.getState().entries).toMatchObject([
				{ query: "SELECT id FROM customers;", rowCount: 2, durationMs: 4.5 },
			]),
		);
		expect(useQueryHistoryStore.getState().entries[0].error).toBeUndefined();
	});

	it("records a failed run with its error", async () => {
		fakeServer({
			"POST /query": { status: 400, data: { error: 'relation "missing" does not exist' } },
		});
		renderRunner();

		await runQuery("SELECT * FROM missing;");

		await vi.waitFor(() =>
			expect(useQueryHistoryStore.getState().entries).toMatchObject([
				{ query: "SELECT * FROM missing;", error: 'relation "missing" does not exist' },
			]),
		);
	});
});
