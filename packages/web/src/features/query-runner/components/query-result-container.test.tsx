import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeServer } from "../../../../tests/api";
import { connectTo } from "../../../../tests/connection";
import { giveElementsAViewport } from "../../../../tests/viewport";
import { useExecuteQuery } from "../hooks/use-execute-query";
import { QueryResultContainer } from "./query-result-container";

/*
 * Failure modes:
 * - A result column whose name has a dot (`SELECT 1 AS "a.b"`) is read as a nested path and
 *   shows nothing.
 * - Export CSV downloads something other than the rows on screen, in another column order, or
 *   under a name without the .csv extension.
 * - Copy JSON copies a single line, the columns, or nothing at all.
 * - Export and copy are offered for a result with no rows.
 */

const Runner = () => {
	const execution = useExecuteQuery();

	return (
		<>
			<button
				type="button"
				onClick={() => execution.mutate("SELECT 1")}
			>
				Run
			</button>
			<QueryResultContainer
				execution={execution}
				view="table"
			/>
		</>
	);
};

/** Runs a query the fake server answers with `result`, and waits for the result to show. */
const runWithResult = async (result: {
	columns: string[];
	rows: Record<string, unknown>[];
}) => {
	fakeServer({
		"POST /query": {
			data: { data: { rowCount: result.rows.length, duration: 1, ...result } },
		},
	});
	render(
		<QueryClientProvider client={new QueryClient()}>
			<Runner />
		</QueryClientProvider>,
	);

	await userEvent.click(screen.getByRole("button", { name: "Run" }));
	await screen.findByRole("region", { name: "Query results" });
};

describe("query results", () => {
	beforeEach(() => {
		giveElementsAViewport();
		connectTo("pg");
	});

	it("shows the value of a column whose name has a dot", async () => {
		await runWithResult({ columns: ["a.b"], rows: [{ "a.b": "dotted value" }] });

		expect(await screen.findByText("dotted value")).toBeInTheDocument();
	});
});

describe("query results export", () => {
	const rows = [
		{ id: 1, name: "Amara, Okafor" },
		{ id: 2, name: null },
	];

	beforeEach(() => {
		giveElementsAViewport();
		connectTo("pg");
	});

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

		await runWithResult({ columns: ["name", "id"], rows });
		fireEvent.click(await screen.findByRole("button", { name: "Export CSV" }));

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

		await runWithResult({ columns: ["id", "name"], rows });
		fireEvent.click(await screen.findByRole("button", { name: "Copy JSON" }));

		await waitFor(() =>
			expect(writeText).toHaveBeenCalledWith(
				'[\n  {\n    "id": 1,\n    "name": "Amara, Okafor"\n  },\n  {\n    "id": 2,\n    "name": null\n  }\n]',
			),
		);
	});

	it("offers no export for a result without rows", async () => {
		await runWithResult({ columns: ["id"], rows: [] });

		expect(await screen.findByText("0 rows returned")).toBeInTheDocument();
		expect(screen.queryByRole("button", { name: "Export CSV" })).not.toBeInTheDocument();
		expect(screen.queryByRole("button", { name: "Copy JSON" })).not.toBeInTheDocument();
	});
});
