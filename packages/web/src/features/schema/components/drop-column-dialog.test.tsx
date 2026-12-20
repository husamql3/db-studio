import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { useDatabaseStore } from "@/stores/database.store";
import { useOverlayStore } from "@/stores/overlay.store";
import { fakeServer } from "../../../../tests/api";
import { connectTo } from "../../../../tests/connection";
import { openDropColumn } from "../stores/schema-edit.store";
import { DropColumnDialog } from "./drop-column-dialog";

const DROP = "DELETE /tables/users/columns/age";

const renderDialog = () => {
	openDropColumn("age");
	render(
		<QueryClientProvider client={new QueryClient()}>
			<DropColumnDialog
				tableName="users"
				schemaName={undefined}
			/>
		</QueryClientProvider>,
	);
};

describe("DropColumnDialog", () => {
	beforeEach(() => {
		useDatabaseStore.setState({ selectedDatabase: "shop" });
		connectTo("pg");
		useOverlayStore.setState({ openOverlays: [] });
	});

	it("stays open when the drop fails, so it can be retried or cancelled", async () => {
		const sent = fakeServer({ [DROP]: { status: 409, data: { error: "column is in use" } } });
		renderDialog();

		await userEvent.setup().click(screen.getByRole("button", { name: "Drop Column" }));

		await waitFor(() => expect(sent).toHaveLength(1));
		await waitFor(() =>
			expect(screen.getByRole("button", { name: "Drop Column" })).toBeEnabled(),
		);
		expect(screen.getByRole("dialog")).toBeInTheDocument();
	});

	it("closes once the drop succeeds", async () => {
		const sent = fakeServer({ [DROP]: { data: { data: "Column age dropped" } } });
		renderDialog();

		await userEvent.setup().click(screen.getByRole("button", { name: "Drop Column" }));

		await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
		expect(sent[0].params).toMatchObject({ db: "shop", cascade: "false" });
	});
});
