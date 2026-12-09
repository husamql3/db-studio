import { create } from "zustand";

export type RunnerRequest = { id: number; query: string; run: boolean };

export const useRunnerRequestStore = create<{ request: RunnerRequest | null }>()(() => ({
	request: null,
}));

let lastId = 0;

/**
 * Hands `query` to the Query Runner page, which loads it into its editor (and runs it when `run`)
 * as soon as it is mounted. The query stays out of the URL, so long queries are never cut.
 */
export const sendToRunner = (query: string, { run = false } = {}) => {
	lastId += 1;
	useRunnerRequestStore.setState({ request: { id: lastId, query, run } });
};
