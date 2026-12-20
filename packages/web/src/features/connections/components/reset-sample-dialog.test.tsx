// Failure modes:
// 1. The dialog sits inside a saved-connection row (React tree, not DOM), so a click on Cancel or
//    Reset bubbles to the row and connects to the sample, resetting the workspace.
// 2. A failed reset leaves this tab on the connection the server already closed, because the
//    connection list is only refreshed when the reset succeeds.
import type {
	ConnectionSummarySchemaType,
	ConnectionsStateSchemaType,
} from "@db-studio/shared/types";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { rootApi } from "@/shared/api";
import { useOverlayStore } from "@/stores/overlay.store";
import { fakeServer } from "../../../../tests/api";
import { useConnections } from "../hooks/use-connections";
import { ResetSampleDialog } from "./reset-sample-dialog";

vi.mock("@tanstack/react-router", () => ({ useNavigate: () => vi.fn() }));

vi.mock("@/lib/logger", () => ({
	logger: { request: vi.fn(), response: vi.fn(), error: vi.fn() },
}));

const sample: ConnectionSummarySchemaType = {
	id: "saved-sample",
	name: "Sample",
	color: null,
	readOnly: false,
	lastUsedAt: 1,
	dbType: "sqlite",
	maskedUrl: "sqlite:///home/ada/.dbstudio/sample.sqlite",
	isSample: true,
};

const state: ConnectionsStateSchemaType = {
	connections: [sample],
	active: { id: sample.id, dbType: "sqlite", connectionId: "tab-1", readOnly: false },
	startupFailure: null,
};

/** The list the dialog sits in, which reads the saved connections. */
const ConnectionList = ({ children }: { children: ReactNode }) =>
	useConnections().isLoading ? null : children;

const renderInRow = (resetStatus: number) => {
	const sent = fakeServer(
		{
			"GET /connections": { data: { data: state } },
			"POST /connections/sample/reset": { status: resetStatus, data: { data: state } },
		},
		rootApi,
	);

	const rowClick = vi.fn();

	render(
		<QueryClientProvider
			client={
				new QueryClient({
					defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
				})
			}
		>
			{/* biome-ignore lint/a11y/noStaticElementInteractions: stands in for the saved-connection row */}
			{/* biome-ignore lint/a11y/useKeyWithClickEvents: only clicks are under test */}
			<div onClick={rowClick}>
				<ConnectionList>
					<ResetSampleDialog />
				</ConnectionList>
			</div>
		</QueryClientProvider>,
	);

	return { sent, rowClick };
};

describe("ResetSampleDialog", () => {
	beforeEach(() => {
		useOverlayStore.setState({ openOverlays: ["connections.reset-sample"] });
	});

	it("keeps Cancel inside the dialog instead of clicking the row behind it", async () => {
		const { rowClick } = renderInRow(200);

		await userEvent.click(await screen.findByRole("button", { name: "Cancel" }));

		expect(rowClick).not.toHaveBeenCalled();
	});

	it("refreshes the connection list when the reset fails", async () => {
		const { sent } = renderInRow(500);
		const listFetches = () => sent.filter((r) => r.url === "/connections").length;

		await waitFor(() => expect(listFetches()).toBe(1));
		await userEvent.click(await screen.findByRole("button", { name: "Reset" }));

		await waitFor(() => expect(listFetches()).toBe(2));
	});
});
