import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { history } from "@/lib/history";
import { onConnectionReset } from "@/stores/connection-reset";

export type RunnerRequest = { id: number; query: string; run: boolean };

export const useRunnerRequestStore = create<{ request: RunnerRequest | null }>()(() => ({
	request: null,
}));

let lastId = 0;

const runnerOpen = () => history.location.pathname.startsWith("/runner");

/** Whether a Query Runner page is open, so `openInRunner` loads the query in place. */
export const useRunnerOpen = () => useSyncExternalStore(history.subscribe, runnerOpen);

/**
 * Loads `query` into the Query Runner, and runs it when `run`, opening the runner unless one is
 * open already. The query stays out of the URL, so long queries are never cut.
 */
export const openInRunner = (query: string, { run = false } = {}) => {
	lastId += 1;
	useRunnerRequestStore.setState({ request: { id: lastId, query, run } });

	if (!runnerOpen()) history.push("/runner");
};

onConnectionReset(() => useRunnerRequestStore.setState({ request: null }));
