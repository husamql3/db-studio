import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render as rtlRender, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useDatabaseStore } from "@/stores/database.store";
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
