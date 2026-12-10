import { TooltipProvider } from "@db-studio/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import * as monaco from "monaco-editor";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { resetConnectionState } from "@/stores/connection-reset";
import { RunnerScreen } from "./runner-screen";

/*
 * Failure modes:
 * - With two statements in the editor and one highlighted, Run sends the whole buffer, which the
 *   server refuses ("one statement at a time") or answers with the wrong statement's rows.
 * - Cmd/Ctrl+Enter sends the whole buffer while a statement is highlighted.
 * - A whitespace-only selection (an empty line) is sent as the query and fails as empty.
 * - Run keeps the selection's label after the selection is gone, so the user cannot tell what
 *   will run.
 */

// The queries the runner sent to the server, in order.
const sent = vi.hoisted((): string[] => []);

vi.mock("@/shared/api", async (importOriginal) => ({
	...(await importOriginal<typeof import("@/shared/api")>()),
	executeQuery: async ({ query }: { query: string }) => {
		sent.push(query);

		return { data: { data: { columns: [], rows: [], rowCount: 0, duration: 1 } } };
	},
}));

vi.mock("@tanstack/react-router", () => ({ useNavigate: () => vi.fn() }));

// happy-dom has no 2D canvas, and Monaco's overview ruler draws on one.
vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
	// SAFETY: Monaco only calls drawing methods on it, which may all do nothing here.
	() => new Proxy({}, { get: () => () => {} }) as CanvasRenderingContext2D,
);

// Monaco's WebKit clipboard workaround hands happy-dom's ClipboardItem a promise that each click
// rejects and nothing observes; without a clipboard it skips the workaround.
Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined });

const CUSTOMERS = "SELECT name, email FROM customers LIMIT 3;";
const PRODUCTS = "SELECT sku, name, price FROM products LIMIT 3;";
const BUFFER = `${CUSTOMERS}\n\n${PRODUCTS}`;

const renderRunner = async () => {
	render(
		<QueryClientProvider client={new QueryClient()}>
			<NuqsTestingAdapter>
				<TooltipProvider>
					<RunnerScreen initialQuery={BUFFER} />
				</TooltipProvider>
			</NuqsTestingAdapter>
		</QueryClientProvider>,
	);

	await waitFor(() => expect(monaco.editor.getEditors()).toHaveLength(1));

	return monaco.editor.getEditors()[0];
};

const select = (
	editor: monaco.editor.ICodeEditor,
	[startLine, startColumn, endLine, endColumn]: [number, number, number, number],
) =>
	act(() =>
		editor.setSelection(new monaco.Selection(startLine, startColumn, endLine, endColumn)),
	);

const runButton = () => screen.getByRole("button", { name: /^Run/ });

describe("RunnerScreen run selection", () => {
	// The runner lazy-loads the editor, whose first import takes seconds on a busy machine.
	beforeAll(() => import("../components/code-editor"), 30_000);

	beforeEach(() => {
		resetConnectionState();
		sent.length = 0;
	});

	it("runs only the highlighted statement from the Run button", async () => {
		const editor = await renderRunner();
		select(editor, [3, 1, 3, PRODUCTS.length + 1]);

		expect(runButton()).toHaveAccessibleName("Run selection");
		fireEvent.click(runButton());

		await waitFor(() => expect(sent).toEqual([PRODUCTS]));
	});

	it("runs only the highlighted statement from Cmd/Ctrl+Enter", async () => {
		const editor = await renderRunner();
		select(editor, [3, 1, 3, PRODUCTS.length + 1]);

		act(() => editor.trigger("keyboard", "runner.execute", null));

		await waitFor(() => expect(sent).toEqual([PRODUCTS]));
	});

	it("runs the whole editor once the selection collapses", async () => {
		const editor = await renderRunner();
		select(editor, [3, 1, 3, PRODUCTS.length + 1]);
		select(editor, [1, 1, 1, 1]);

		expect(runButton()).toHaveAccessibleName("Run");
		fireEvent.click(runButton());

		await waitFor(() => expect(sent).toEqual([BUFFER]));
	});

	it("runs the whole editor when only whitespace is highlighted", async () => {
		const editor = await renderRunner();
		// The end of line 1 through the start of line 3: the newlines between the statements.
		select(editor, [1, CUSTOMERS.length + 1, 3, 1]);

		expect(runButton()).toHaveAccessibleName("Run");
		fireEvent.click(runButton());

		await waitFor(() => expect(sent).toEqual([BUFFER]));
	});
});
