import type { ExecuteQueryResult } from "@db-studio/shared/types";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { afterEach, describe, expect, it, vi } from "vitest";
import { QueryResultContainer } from "./query-result-container";

/*
 * Failure modes:
 * - A result that carries rows and a `message` (MongoDB `count`, Redis string replies) shows
 *   only the message and hides the rows.
 * - A SQL read that matched nothing hides its column headers behind a bare "OK".
 * - A read that ran and matched nothing still asks the user to run the query.
 * - A Redis command error, which arrives with status 200 in `results.error`, is not shown as
 *   an error.
 * - Export CSV downloads something other than the rows on screen, in another column order, or
 *   under a name without the .csv extension.
 * - Copy JSON copies a single line, the columns, or nothing at all.
 * - Export and copy are offered for a result with no rows.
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

describe("QueryResultContainer export", () => {
	const rows = [
		{ id: 1, name: "Amara, Okafor" },
		{ id: 2, name: null },
	];

	afterEach(() => vi.restoreAllMocks());

	it("downloads the rows as query-results.csv", async () => {
		let blob: Blob | undefined;
		let downloadName: string | undefined;
		vi.spyOn(URL, "createObjectURL").mockImplementation((object) => {
			if (object instanceof Blob) blob = object;

			return "blob:results";
		});
		vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
		vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
			this: HTMLAnchorElement,
		) {
			downloadName = this.download;
		});

		renderResults(result({ columns: ["name", "id"], rows, rowCount: 2 }));
		fireEvent.click(screen.getByRole("button", { name: "Export CSV" }));

		expect(downloadName).toBe("query-results.csv");
		expect(blob?.type).toContain("text/csv");
		expect(await blob?.text()).toBe('name,id\r\n"Amara, Okafor",1\r\n,2');
	});

	it("copies the rows as indented JSON", async () => {
		const writeText = vi.fn(() => Promise.resolve());
		Object.defineProperty(navigator, "clipboard", {
			configurable: true,
			value: { writeText },
		});

		renderResults(result({ columns: ["id", "name"], rows, rowCount: 2 }));
		fireEvent.click(screen.getByRole("button", { name: "Copy JSON" }));

		await waitFor(() =>
			expect(writeText).toHaveBeenCalledWith(
				'[\n  {\n    "id": 1,\n    "name": "Amara, Okafor"\n  },\n  {\n    "id": 2,\n    "name": null\n  }\n]',
			),
		);
	});

	it("offers no export for a result without rows", () => {
		renderResults(result({ columns: ["id"], message: "OK" }));

		expect(screen.queryByRole("button", { name: "Export CSV" })).not.toBeInTheDocument();
		expect(screen.queryByRole("button", { name: "Copy JSON" })).not.toBeInTheDocument();
	});
});
