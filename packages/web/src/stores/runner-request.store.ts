import { create } from "zustand";
import { history } from "@/lib/history";
import { sectionOf } from "@/lib/sections";
import { onConnectionReset } from "@/stores/connection-reset";

export const useRunnerRequestStore = create<{
	request: { query: string; run: boolean; example: boolean } | null;
}>()(() => ({
	request: null,
}));

/**
 * Loads `query` into the Query Runner, and runs it when `run`, opening the runner unless one is
 * open already. The query stays out of the URL, so long queries are never cut. An `example` leaves
 * the unsaved scratchpad in place.
 */
export const openInRunner = (query: string, { run = false, example = false } = {}) => {
	useRunnerRequestStore.setState({ request: { query, run, example } });

	if (sectionOf(history.location.pathname)?.id !== "runner") history.push("/runner");
};

onConnectionReset(() => useRunnerRequestStore.setState({ request: null }));
