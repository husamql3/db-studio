import type { ServerLogEntrySchemaType } from "@db-studio/shared/types";
import { TooltipProvider } from "@db-studio/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useDatabaseStore } from "@/stores/database.store";
import { fakeServer } from "../../../../tests/api";
import { connectTo } from "../../../../tests/connection";
import { LogsScreen } from "./logs-screen";

/*
 * Failure modes:
 * - A space typed around the search text must match too, so a line whose match ends the line
 *   (an error code with nothing after it) disappears.
 */

const entry = (message: string, code?: string): ServerLogEntrySchemaType => ({
	ts: "2026-10-19T10:00:00.000Z",
	level: "error",
	rawLevel: "ERROR",
	message,
	code,
	detail: {},
});

describe("LogsScreen search", () => {
	beforeEach(() => {
		Element.prototype.scrollTo = vi.fn();
		connectTo("pg");
		useDatabaseStore.setState({ selectedDatabase: "shop" });
	});

	it("ignores spaces around the search text", async () => {
		fakeServer({
			"GET /logs": {
				data: {
					data: {
						available: true,
						source: "pg_log",
						entries: [entry("relation does not exist", "42P01"), entry("deadlock detected")],
					},
				},
			},
		});

		render(
			<QueryClientProvider client={new QueryClient()}>
				<TooltipProvider>
					<LogsScreen />
				</TooltipProvider>
			</QueryClientProvider>,
		);

		await screen.findByText("deadlock detected");
		await userEvent.type(screen.getByLabelText("Search the server log"), " 42p01 ");

		expect(screen.getByText("relation does not exist")).toBeInTheDocument();
		expect(screen.queryByText("deadlock detected")).not.toBeInTheDocument();
	});
});
