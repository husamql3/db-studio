import {
	createMemoryHistory,
	createRootRoute,
	createRouter,
	RouterProvider,
} from "@tanstack/react-router";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NuqsTestingAdapter, type UrlUpdateEvent } from "nuqs/adapters/testing";
import { describe, expect, it, vi } from "vitest";
import type { ApiError } from "@/shared/api";
import { useDatabaseStore } from "@/stores/database.store";
import { TableErrorState } from "./table-error-state";

const FILTERS = JSON.stringify([{ columnName: "missing", operator: "=", value: "1" }]);

const renderError = async (
	searchParams: Record<string, string>,
	error: ApiError = new Error("no such column: missing"),
) => {
	const onRetry = vi.fn();
	const onUrlUpdate = vi.fn<(event: UrlUpdateEvent) => void>();

	const router = createRouter({
		routeTree: createRootRoute({
			component: () => (
				<TableErrorState
					tableName="people"
					errorTableData={error}
					errorTableCols={null}
					onRetry={onRetry}
				/>
			),
		}),
		history: createMemoryHistory(),
	});

	render(
		<NuqsTestingAdapter
			searchParams={searchParams}
			onUrlUpdate={onUrlUpdate}
		>
			<RouterProvider router={router} />
		</NuqsTestingAdapter>,
	);
	await screen.findByRole("button", { name: "Retry" });

	return { onRetry, onUrlUpdate };
};

describe("TableErrorState", () => {
	it("clears the filters and returns to the first page", async () => {
		const user = userEvent.setup();
		const { onUrlUpdate } = await renderError({ filters: FILTERS, cursor: "abc", dir: "asc" });

		await user.click(screen.getByRole("button", { name: "Clear filters" }));

		expect(onUrlUpdate).toHaveBeenCalled();
		expect(onUrlUpdate.mock.lastCall?.[0].queryString).toBe("");
	});

	it("retries the failed load", async () => {
		const user = userEvent.setup();
		const { onRetry } = await renderError({});

		await user.click(screen.getByRole("button", { name: "Retry" }));

		expect(onRetry).toHaveBeenCalledTimes(1);
	});

	it("offers no Clear filters when no filter is applied", async () => {
		await renderError({});

		expect(screen.getByText("no such column: missing")).toBeInTheDocument();
		expect(screen.queryByRole("button", { name: "Clear filters" })).not.toBeInTheDocument();
		expect(screen.queryByRole("link", { name: "Switch connection" })).not.toBeInTheDocument();
	});

	it("names a 503 as an unreachable database and offers another connection", async () => {
		await renderError(
			{ filters: FILTERS },
			Object.assign(new Error("connect ECONNREFUSED 127.0.0.1:5434"), { status: 503 }),
		);

		expect(screen.getByText("Database unreachable")).toBeInTheDocument();
		expect(screen.queryByText("Something went wrong")).not.toBeInTheDocument();
		expect(screen.getByText("connect ECONNREFUSED 127.0.0.1:5434")).toBeInTheDocument();
		expect(screen.getByRole("link", { name: "Switch connection" })).toHaveAttribute(
			"href",
			"/connect",
		);
		expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Clear filters" })).toBeInTheDocument();
	});

	/*
	 * Reporting a problem. Failure modes:
	 * - a db-studio bug (500) leaves the user no way to tell the maintainer, or a report so bare
	 *   it cannot be matched to the server log or error report;
	 * - the report carries the error text, which can quote the user's rows, to GitHub;
	 * - the user's own stopped database (503) or SQL mistake (400) is offered as a db-studio bug.
	 */
	it("offers a bug report for a server fault, with its request ID but not its text", async () => {
		useDatabaseStore.setState({ dbType: "pg" });
		await renderError(
			{},
			Object.assign(new Error("Key (email)=(ada@example.com) broke"), {
				status: 500,
				requestId: "req-42",
			}),
		);

		const href = screen.getByRole("link", { name: "Report a problem" }).getAttribute("href");
		const url = new URL(href ?? "");
		expect(url.origin + url.pathname).toBe("https://github.com/husamql3/db-studio/issues/new");
		expect(url.searchParams.get("template")).toBe("bug_report.yml");
		expect(url.searchParams.get("logs")).toBe("Database: pg\nStatus: 500\nRequest ID: req-42");
		expect(href).not.toContain("ada");
	});

	it.each([
		["a stopped database", 503],
		["a mistake in the request", 400],
	])("offers no bug report for %s", async (_case, status) => {
		await renderError({}, Object.assign(new Error("refused"), { status }));

		expect(screen.queryByRole("link", { name: "Report a problem" })).not.toBeInTheDocument();
	});
});
