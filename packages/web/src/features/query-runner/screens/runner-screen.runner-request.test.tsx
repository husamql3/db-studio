import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render as rtlRender, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useDatabaseStore } from "@/stores/database.store";
import { useQueryHistoryStore } from "../stores/query-history.store";
import { sendToRunner, useRunnerRequestStore } from "../stores/runner-request.store";
import { RunnerScreen } from "./runner-screen";

const executeQuery = vi.hoisted(() => vi.fn());

// The runner loads the tables (autocomplete, starter query) through React Query.
const render = (ui: ReactElement) =>
	rtlRender(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);

vi.mock("@tanstack/react-router", () => ({ useNavigate: () => vi.fn() }));

// No server here: the tables the runner asks for never arrive.
vi.mock("@/shared/api", async (importOriginal) => ({
	...(await importOriginal<typeof import("@/shared/api")>()),
	getTables: () => new Promise(() => {}),
	getSchemaGraph: () => new Promise(() => {}),
}));

vi.mock("../hooks/use-execute-query", () => ({
	useExecuteQuery: () => ({ executeQuery, isExecutingQuery: false, executeQueryError: null }),
}));

// Monaco cannot run in happy-dom; the editor's content is what it was created with.
vi.mock("../components/code-editor", () => ({
	CodeEditor: ({ initialQuery }: { initialQuery: string }) => (
		<output aria-label="Query editor">{initialQuery}</output>
	),
}));

// Schema autocomplete would request the tables from a server that is not running.
vi.mock("@/hooks/use-tables-with-columns", () => ({
	useTablesWithColumns: () => ({ tables: undefined }),
}));

vi.mock("../components/runner-header", () => ({ RunnerHeader: () => null }));

vi.mock("../components/query-result-container", () => ({ QueryResultContainer: () => null }));

describe("RunnerScreen with queries sent from the assistant", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		useDatabaseStore.setState({ dbType: "pg", selectedDatabase: "shop" });
		useRunnerRequestStore.setState({ request: null });
	});

	it("loads and runs a query sent before the runner opened", async () => {
		sendToRunner("SELECT 1;", { run: true });
		render(<RunnerScreen />);

		expect(await screen.findByLabelText("Query editor")).toHaveTextContent("SELECT 1;");
		expect(executeQuery).toHaveBeenCalledWith({ query: "SELECT 1;" }, expect.anything());
		expect(useRunnerRequestStore.getState().request).toBeNull();
	});

	it("inserts a query into the open runner without running it", async () => {
		render(<RunnerScreen initialQuery="SELECT 'old';" />);
		expect(await screen.findByLabelText("Query editor")).toHaveTextContent("SELECT 'old';");

		act(() => sendToRunner("SELECT 2;"));

		expect(await screen.findByLabelText("Query editor")).toHaveTextContent("SELECT 2;");
		expect(executeQuery).not.toHaveBeenCalled();
	});

	it("leaves the query for the runner page when embedded in another screen", async () => {
		sendToRunner("SELECT 3;", { run: true });
		render(
			<RunnerScreen
				initialQuery="-- routine source"
				embedded
			/>,
		);

		expect(await screen.findByLabelText("Query editor")).toHaveTextContent(
			"-- routine source",
		);
		expect(executeQuery).not.toHaveBeenCalled();
		expect(useRunnerRequestStore.getState().request).toMatchObject({ query: "SELECT 3;" });
	});
});

/*
 * Failure modes:
 * - A query that fails never reaches the history, so the user cannot get it back to fix it.
 * - A Redis error, which arrives with status 200 in `error`, is recorded as a success.
 * - The history records the row count or duration of another run.
 */
describe("RunnerScreen execution history", () => {
	beforeEach(() => {
		executeQuery.mockReset();
		useDatabaseStore.setState({ dbType: "pg", selectedDatabase: "shop" });
		useRunnerRequestStore.setState({ request: null });
		useQueryHistoryStore.setState({ entries: [] });
	});

	const runThroughRunner = async (query: string) => {
		sendToRunner(query, { run: true });
		render(<RunnerScreen />);
		await screen.findByLabelText("Query editor");
	};

	it("records a successful run with its row count and duration", async () => {
		executeQuery.mockImplementation((_variables, { onSuccess }) =>
			onSuccess({ columns: ["id"], rows: [{ id: 1 }, { id: 2 }], rowCount: 2, duration: 4.5 }),
		);

		await runThroughRunner("SELECT id FROM customers;");

		expect(useQueryHistoryStore.getState().entries).toMatchObject([
			{ query: "SELECT id FROM customers;", rowCount: 2, durationMs: 4.5, error: undefined },
		]);
	});

	it("records a failed run with its error", async () => {
		executeQuery.mockImplementation((_variables, { onError }) =>
			onError(new Error('relation "missing" does not exist')),
		);

		await runThroughRunner("SELECT * FROM missing;");

		expect(useQueryHistoryStore.getState().entries).toMatchObject([
			{ query: "SELECT * FROM missing;", error: 'relation "missing" does not exist' },
		]);
	});

	it("records a Redis error reply as an error", async () => {
		executeQuery.mockImplementation((_variables, { onSuccess }) =>
			onSuccess({
				columns: ["error"],
				rows: [{ error: "ERR unknown command 'NOPE'" }],
				rowCount: 1,
				duration: 1,
				error: "ERR unknown command 'NOPE'",
			}),
		);

		await runThroughRunner("NOPE");

		expect(useQueryHistoryStore.getState().entries[0]).toMatchObject({
			query: "NOPE",
			error: "ERR unknown command 'NOPE'",
		});
	});
});
