import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { fakeServer } from "../../../../tests/api";
import { connectTo } from "../../../../tests/connection";
import { giveElementsAViewport } from "../../../../tests/viewport";
import { useExecuteQuery } from "../hooks/use-execute-query";
import { QueryResultContainer } from "./query-result-container";

/*
 * Failure modes:
 * - A result column whose name has a dot (`SELECT 1 AS "a.b"`) is read as a nested path and
 *   shows nothing.
 */

const Runner = () => {
	const execution = useExecuteQuery();

	return (
		<>
			<button
				type="button"
				onClick={() => execution.mutate('SELECT 1 AS "a.b"')}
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

describe("query results", () => {
	beforeEach(() => {
		giveElementsAViewport();
		connectTo("pg");
	});

	it("shows the value of a column whose name has a dot", async () => {
		fakeServer({
			"POST /query": {
				data: { data: { columns: ["a.b"], rows: [{ "a.b": "dotted value" }] } },
			},
		});
		render(
			<QueryClientProvider client={new QueryClient()}>
				<Runner />
			</QueryClientProvider>,
		);

		await userEvent.click(screen.getByRole("button", { name: "Run" }));

		expect(await screen.findByText("dotted value")).toBeInTheDocument();
	});
});
