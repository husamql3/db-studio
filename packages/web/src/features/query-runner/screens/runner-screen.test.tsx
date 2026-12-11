import { EDITOR_LANGUAGES } from "@db-studio/shared/types";
import { TooltipProvider } from "@db-studio/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetConnectionState } from "@/stores/connection-reset";
import { useQueriesStore } from "@/stores/queries.store";
import { RunnerScreen } from "./runner-screen";

/*
 * Failure modes:
 * - Leaving `/runner` (to look at a table) unmounts the screen and the unsaved scratchpad comes
 *   back as the placeholder.
 * - Typing in a saved query, or in a query handed in through `?cmd=`, overwrites the scratchpad.
 * - Switching to another connection brings the old connection's scratchpad back.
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
			aria-label="SQL"
			defaultValue={initialQuery}
			onChange={(event) => onQueryChange(event.target.value)}
		/>
	),
}));

vi.mock(import("@tanstack/react-router"), async (importOriginal) => ({
	...(await importOriginal()),
	useNavigate: () => vi.fn(),
}));

const renderRunner = (props: Parameters<typeof RunnerScreen>[0] = {}) =>
	render(
		<QueryClientProvider client={new QueryClient()}>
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

		expect((await editor()).value).toBe(EDITOR_LANGUAGES.pgsql.placeholder);
	});
});
