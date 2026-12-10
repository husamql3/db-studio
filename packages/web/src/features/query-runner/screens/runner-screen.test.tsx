import { TooltipProvider } from "@db-studio/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { useEffect } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { tableKeys } from "@/shared/query/keys";
import { resetConnectionState } from "@/stores/connection-reset";
import { useDatabaseStore } from "@/stores/database.store";
import { useQueriesStore } from "@/stores/queries.store";
import { PLACEHOLDER_QUERIES } from "../placeholders";
import { RunnerScreen } from "./runner-screen";

/*
 * Failure modes:
 * - Leaving `/runner` (to look at a table) unmounts the screen and the unsaved scratchpad comes
 *   back as the placeholder.
 * - Typing in a saved query, or in a query handed in through `?cmd=`, overwrites the scratchpad.
 * - Switching to another connection brings the old connection's scratchpad back.
 * - An untouched scratchpad opens on a comment that runs nothing, instead of a query on a real
 *   table.
 * - The tables arriving after the runner opened replace what the user already typed, or never
 *   replace the placeholder.
 * - The starter query replaces a restored draft, a saved query or a handed-in query.
 * - Leaving the runner before the tables loaded keeps the placeholder as the draft for good.
 */

// Monaco does not run in happy-dom; a textarea stands in with the same props contract: it is
// recreated when its initial query changes and reports that query when created.
const FakeEditor = ({
	initialQuery,
	onQueryChange,
}: {
	initialQuery: string;
	onQueryChange: (query: string) => void;
}) => {
	// oxlint-disable-next-line react-hooks/exhaustive-deps -- like Monaco, reports once per query
	useEffect(() => onQueryChange(initialQuery), [initialQuery]);

	return (
		<textarea
			key={initialQuery}
			aria-label="SQL"
			defaultValue={initialQuery}
			onChange={(event) => onQueryChange(event.target.value)}
		/>
	);
};

vi.mock("../components/code-editor", () => ({ CodeEditor: FakeEditor }));

vi.mock("@tanstack/react-router", () => ({ useNavigate: () => vi.fn() }));

// The tables arrive only when a test puts them in the cache.
vi.mock("@/shared/api", async (importOriginal) => ({
	...(await importOriginal<typeof import("@/shared/api")>()),
	getTables: () => new Promise(() => {}),
	getSchemaGraph: () => new Promise(() => {}),
}));

const renderRunner = (
	props: Parameters<typeof RunnerScreen>[0] = {},
	client = new QueryClient(),
) =>
	render(
		<QueryClientProvider client={client}>
			<NuqsTestingAdapter>
				<TooltipProvider>
					<RunnerScreen {...props} />
				</TooltipProvider>
			</NuqsTestingAdapter>
		</QueryClientProvider>,
	);

const editor = () => screen.findByLabelText<HTMLTextAreaElement>("SQL");

const typeSql = async (text: string) =>
	fireEvent.change(await editor(), { target: { value: text } });

describe("RunnerScreen scratchpad", () => {
	beforeEach(() => {
		resetConnectionState();
		sessionStorage.clear();
	});

	it("restores unsaved SQL after the screen unmounts and mounts again", async () => {
		const { unmount } = renderRunner();
		await typeSql("SELECT email FROM customers");
		unmount();

		renderRunner();

		expect((await editor()).value).toBe("SELECT email FROM customers");
	});

	it("keeps the scratchpad when a saved or handed-in query is edited", async () => {
		const first = renderRunner();
		await typeSql("SELECT 1");
		first.unmount();

		const queryId = useQueriesStore.getState().addQuery("SELECT * FROM orders");
		const saved = renderRunner({ queryId });
		await typeSql("SELECT * FROM orders WHERE total_cents > 0");
		saved.unmount();

		const handedIn = renderRunner({ initialQuery: "SELECT 2" });
		await typeSql("SELECT 3");
		handedIn.unmount();

		renderRunner();

		expect((await editor()).value).toBe("SELECT 1");
	});

	it("starts from the placeholder after switching connection", async () => {
		const { unmount } = renderRunner();
		await typeSql("SELECT email FROM customers");
		unmount();

		resetConnectionState();
		renderRunner();

		expect((await editor()).value).toBe(PLACEHOLDER_QUERIES.pgsql);
	});
});

describe("RunnerScreen starter query", () => {
	const starter = 'SELECT * FROM "customers" LIMIT 50;\n';
	let client: QueryClient;

	// React Query tells its observers on the next tick; wait for it so the screen has the tables.
	const loadTables = () =>
		act(async () => {
			client.setQueryData(tableKeys.list("shop"), {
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
		resetConnectionState();
		sessionStorage.clear();
		useDatabaseStore.setState({ selectedDatabase: "shop", dbType: "sqlite" });
		client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
	});

	it("opens an untouched scratchpad on the first table", async () => {
		await loadTables();
		renderRunner({}, client);

		expect((await editor()).value).toBe(starter);
	});

	it("swaps the placeholder for the starter when the tables load later", async () => {
		renderRunner({}, client);
		expect((await editor()).value).toBe(PLACEHOLDER_QUERIES.pgsql);

		await loadTables();

		expect((await editor()).value).toBe(starter);
	});

	it("keeps what the user typed before the tables loaded", async () => {
		renderRunner({}, client);
		await typeSql("SELECT 1");

		await loadTables();

		expect((await editor()).value).toBe("SELECT 1");
	});

	it("keeps a restored draft, a saved query and a handed-in query", async () => {
		await loadTables();
		const first = renderRunner({}, client);
		await typeSql("SELECT email FROM customers");
		first.unmount();

		const restored = renderRunner({}, client);
		expect((await editor()).value).toBe("SELECT email FROM customers");
		restored.unmount();

		const queryId = useQueriesStore.getState().addQuery("SELECT * FROM orders");
		const saved = renderRunner({ queryId }, client);
		expect((await editor()).value).toBe("SELECT * FROM orders");
		saved.unmount();

		renderRunner({ initialQuery: "SELECT 2" }, client);
		expect((await editor()).value).toBe("SELECT 2");
	});

	it("shows the starter on return when the runner was left before the tables loaded", async () => {
		const first = renderRunner({}, client);
		await editor();
		first.unmount();

		await loadTables();
		renderRunner({}, client);

		expect((await editor()).value).toBe(starter);
	});
});
