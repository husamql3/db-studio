import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AxiosError } from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useActiveConnection } from "@/hooks/use-database-engine";
import { rootApi } from "@/shared/api";
import { SERVER_RECONNECT_INTERVAL_MS, useConnections } from "../hooks/use-connections";
import { ServerUnreachable } from "./server-unreachable";

/** The DB Studio server behind `rootApi`: refuses connections until it is up. */
const server = { isUp: false, requests: 0 };

rootApi.defaults.adapter = async (config) => {
	server.requests += 1;

	if (!server.isUp) throw new AxiosError("Network Error", "ERR_NETWORK", config);

	return {
		data: { data: { connections: [], active: { connectionId: "c1" } } },
		status: 200,
		statusText: "OK",
		headers: {},
		config,
	};
};

// As in src/lib/query-client.ts: no retries, and a newly mounted observer does not refetch.
const APP_QUERY_DEFAULTS = { retry: 0, refetchOnMount: false, refetchOnWindowFocus: false };

/** The root route's choice: the unreachable screen while the server cannot be reached. */
const Gate = () => {
	const { isLoading, isServerUnreachable, isReconnecting, reconnect } = useConnections();
	const active = useActiveConnection();

	if (isServerUnreachable) {
		return (
			<ServerUnreachable
				isReconnecting={isReconnecting}
				onRetry={() => void reconnect()}
			/>
		);
	}

	return <p>{isLoading ? "Loading" : active ? "Connected" : "No connection"}</p>;
};

const renderGate = () =>
	render(
		<QueryClientProvider
			client={new QueryClient({ defaultOptions: { queries: APP_QUERY_DEFAULTS } })}
		>
			<Gate />
		</QueryClientProvider>,
	);

/** Waits until the screen shows and its own attempts have settled. */
const findUnreachable = async () => {
	expect(await screen.findByText("Cannot reach the DB Studio server")).toBeInTheDocument();
	await screen.findByText("Trying again every few seconds");
};

describe("ServerUnreachable", () => {
	beforeEach(() => {
		server.isUp = false;
		server.requests = 0;
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it("reconnects on its own once the server is back", async () => {
		vi.useFakeTimers({ shouldAdvanceTime: true });
		renderGate();
		await findUnreachable();

		// A failed attempt keeps the screen up, never flashing back to loading.
		await act(() => vi.advanceTimersByTimeAsync(SERVER_RECONNECT_INTERVAL_MS));
		await findUnreachable();
		expect(screen.queryByText("Loading")).not.toBeInTheDocument();
		expect(server.requests).toBe(2);

		server.isUp = true;
		await act(() => vi.advanceTimersByTimeAsync(SERVER_RECONNECT_INTERVAL_MS));

		expect(await screen.findByText("Connected")).toBeInTheDocument();
	});

	it("reconnects at once on Retry", async () => {
		const user = userEvent.setup();
		renderGate();
		await findUnreachable();

		server.isUp = true;
		await user.click(screen.getByRole("button", { name: "Retry" }));

		// Sooner than the automatic attempt would come.
		expect(
			await screen.findByText("Connected", undefined, { timeout: 1_000 }),
		).toBeInTheDocument();
	});
});
