import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { tableKeys } from "@/shared/query/keys";
import { useDatabaseStore } from "@/stores/database.store";
import { useOverlayStore } from "@/stores/overlay.store";
import { CommandPalette } from "./command-palette";

/*
 * Failure modes:
 * - The schema visualizer cannot be reached from the palette, only from the nav rail.
 * - The command opens another route than `/visualizer`.
 * - Key-value engines, which have no visualizer, get the command anyway.
 */

const navigate = vi.hoisted(() => vi.fn());

vi.mock("@tanstack/react-router", () => ({
	useNavigate: () => navigate,
	useLocation: () => ({ pathname: "/runner" }),
	useParams: () => ({}),
	useSearch: () => ({}),
}));

vi.mock("@/features/connections", () => ({
	READ_ONLY_REASON: "Read-only connection",
	useIsReadOnlyConnection: () => false,
}));

const renderPalette = () => {
	useOverlayStore.setState({ openOverlays: ["command-palette.root"] });
	const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
	client.setQueryData(tableKeys.list(useDatabaseStore.getState().selectedDatabase), {
		data: { data: [] },
	});

	return render(
		<QueryClientProvider client={client}>
			<CommandPalette />
		</QueryClientProvider>,
	);
};

describe("CommandPalette", () => {
	beforeEach(() => {
		navigate.mockClear();
	});

	it("opens the schema visualizer", async () => {
		const user = userEvent.setup();
		useDatabaseStore.setState({ selectedDatabase: "shop", dbType: "pg" });
		renderPalette();

		await user.keyboard("erd");
		await user.click(screen.getByRole("option", { name: /Go to Schema Visualizer/ }));

		expect(navigate).toHaveBeenCalledWith({ to: "/visualizer" });
		expect(useOverlayStore.getState().openOverlays).not.toContain("command-palette.root");
	});

	it("offers no visualizer on a key-value engine", () => {
		useDatabaseStore.setState({ selectedDatabase: "0", dbType: "redis" });
		renderPalette();

		expect(screen.getByRole("option", { name: /Go to Query Runner/ })).toBeInTheDocument();
		expect(
			screen.queryByRole("option", { name: /Go to Schema Visualizer/ }),
		).not.toBeInTheDocument();
	});
});
