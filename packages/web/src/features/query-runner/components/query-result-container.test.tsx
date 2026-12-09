import type { ExecuteQueryResult } from "@db-studio/shared/types";
import { render, screen } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { describe, expect, it, vi } from "vitest";
import { QueryResultContainer } from "./query-result-container";

/*
 * Failure modes:
 * - A result that carries rows and a `message` (MongoDB `count`, Redis string replies) shows
 *   only the message and hides the rows.
 * - A SQL read that matched nothing hides its column headers behind a bare "OK".
 * - A read that ran and matched nothing still asks the user to run the query.
 * - A Redis command error, which arrives with status 200 in `results.error`, is not shown as
 *   an error.
 */

const result = (overrides: Partial<ExecuteQueryResult>): ExecuteQueryResult => ({
	columns: [],
	rows: [],
	rowCount: 0,
	duration: 1,
	...overrides,
});

const renderResults = (results: ExecuteQueryResult | null, showAs = "table") =>
	render(
		<NuqsTestingAdapter searchParams={{ showAs }}>
			<QueryResultContainer
				results={results}
				isLoading={false}
				error={null}
				lastExecutedQuery="SELECT 1"
				onClose={vi.fn()}
			/>
		</NuqsTestingAdapter>,
	);

describe("QueryResultContainer", () => {
	it("shows the rows of a MongoDB count instead of its OK message", () => {
		renderResults(
			result({ columns: ["count"], rows: [{ count: 42 }], rowCount: 1, message: "OK" }),
		);

		expect(screen.getByText("count")).toBeInTheDocument();
		expect(screen.queryByText("OK")).not.toBeInTheDocument();
	});

	it("shows the column headers of a SQL read that matched nothing", () => {
		renderResults(result({ columns: ["id", "name"], message: "OK" }));

		expect(screen.getByText("id")).toBeInTheDocument();
		expect(screen.getByText("name")).toBeInTheDocument();
		expect(screen.getByText("0 rows returned")).toBeInTheDocument();
		expect(screen.queryByText("OK")).not.toBeInTheDocument();
	});

	it("says no rows came back for a read without columns or message", () => {
		renderResults(result({}));

		expect(screen.getByText("0 rows returned")).toBeInTheDocument();
		expect(screen.queryByText("Run the query to see the results")).not.toBeInTheDocument();
	});

	it("asks to run the query only before anything ran", () => {
		renderResults(null);

		expect(screen.getByText("Run the query to see the results")).toBeInTheDocument();
	});

	it("shows a Redis command error with a fix suggestion", () => {
		const message = "ERR unknown command 'NOPE'";
		renderResults(result({ columns: ["error"], rows: [{ error: message }], error: message }));

		expect(screen.getByText(`Error: ${message}`)).toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Suggest fix" })).toBeInTheDocument();
	});
});
