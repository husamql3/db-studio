import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NuqsTestingAdapter, type UrlUpdateEvent } from "nuqs/adapters/testing";
import { describe, expect, it, vi } from "vitest";
import { TableErrorState } from "./table-error-state";

const FILTERS = JSON.stringify([{ columnName: "missing", operator: "=", value: "1" }]);

const renderError = (searchParams: Record<string, string>) => {
	const onRetry = vi.fn();
	const onUrlUpdate = vi.fn<(event: UrlUpdateEvent) => void>();
	render(
		<NuqsTestingAdapter
			searchParams={searchParams}
			onUrlUpdate={onUrlUpdate}
		>
			<TableErrorState
				tableName="people"
				errorTableData={new Error("no such column: missing")}
				errorTableCols={null}
				onRetry={onRetry}
			/>
		</NuqsTestingAdapter>,
	);

	return { onRetry, onUrlUpdate };
};

describe("TableErrorState", () => {
	it("clears the filters and returns to the first page", async () => {
		const user = userEvent.setup();
		const { onUrlUpdate } = renderError({ filters: FILTERS, cursor: "abc", dir: "asc" });

		await user.click(screen.getByRole("button", { name: "Clear filters" }));

		expect(onUrlUpdate).toHaveBeenCalled();
		expect(onUrlUpdate.mock.lastCall?.[0].queryString).toBe("");
	});

	it("retries the failed load", async () => {
		const user = userEvent.setup();
		const { onRetry } = renderError({});

		await user.click(screen.getByRole("button", { name: "Retry" }));

		expect(onRetry).toHaveBeenCalledTimes(1);
	});

	it("offers no Clear filters when no filter is applied", () => {
		renderError({});

		expect(screen.getByText("no such column: missing")).toBeInTheDocument();
		expect(screen.queryByRole("button", { name: "Clear filters" })).not.toBeInTheDocument();
	});
});
