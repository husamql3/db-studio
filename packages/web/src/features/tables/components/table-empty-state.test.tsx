import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NuqsTestingAdapter, type UrlUpdateEvent } from "nuqs/adapters/testing";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useOverlayStore } from "@/stores/overlay.store";
import { TableEmptyState } from "./table-empty-state";

const connection = vi.hoisted(() => ({ readOnly: false }));

vi.mock("@/features/connections", () => ({
	useConnections: () => ({
		connections: [{ id: "c1", readOnly: connection.readOnly }],
		active: { id: "c1" },
	}),
}));

const renderEmpty = (searchParams: Record<string, string>) => {
	const onUrlUpdate = vi.fn<(event: UrlUpdateEvent) => void>();
	render(
		<NuqsTestingAdapter
			searchParams={searchParams}
			onUrlUpdate={onUrlUpdate}
		>
			<TableEmptyState tableName="people" />
		</NuqsTestingAdapter>,
	);

	return { onUrlUpdate };
};

describe("TableEmptyState", () => {
	beforeEach(() => {
		connection.readOnly = false;
		useOverlayStore.setState({ openOverlays: [] });
	});

	it("says the filters matched nothing and clears them", async () => {
		const user = userEvent.setup();

		const { onUrlUpdate } = renderEmpty({
			filters: JSON.stringify([{ columnName: "name", operator: "=", value: "Nobody" }]),
		});

		expect(screen.getByText("No rows match the current filters")).toBeInTheDocument();
		expect(screen.queryByRole("button", { name: "Add record" })).not.toBeInTheDocument();

		await user.click(screen.getByRole("button", { name: "Clear filters" }));

		expect(onUrlUpdate.mock.lastCall?.[0].searchParams.has("filters")).toBe(false);
	});

	it("opens the add-record form from an empty table", async () => {
		const user = userEvent.setup();
		renderEmpty({});

		expect(screen.getByText('No rows in "people"')).toBeInTheDocument();
		await user.click(screen.getByRole("button", { name: "Add record" }));

		expect(useOverlayStore.getState().openOverlays).toContain("records.add-record");
	});

	it("offers no Add record on a read-only connection", () => {
		connection.readOnly = true;
		renderEmpty({});

		expect(screen.getByText('No rows in "people"')).toBeInTheDocument();
		expect(screen.queryByRole("button", { name: "Add record" })).not.toBeInTheDocument();
	});
});
