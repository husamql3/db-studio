import { create } from "zustand";
import { persist } from "zustand/middleware";

export const QUERY_HISTORY_LIMIT = 25;

type QueryHistoryEntry = {
	query: string;
	executedAt: number;
	durationMs?: number;
	rowCount?: number;
	error?: string;
};

interface QueryHistoryStore {
	/** Newest first, one entry per distinct query text (so the text is its key). */
	entries: QueryHistoryEntry[];
	recordExecution: (entry: Omit<QueryHistoryEntry, "executedAt">) => void;
	clearHistory: () => void;
}

/** The last queries the runner executed, kept across sessions like saved queries. */
export const useQueryHistoryStore = create<QueryHistoryStore>()(
	persist(
		(set) => ({
			entries: [],
			recordExecution: (entry) =>
				set((state) => ({
					entries: [
						{ ...entry, executedAt: Date.now() },
						...state.entries.filter((existing) => existing.query !== entry.query),
					].slice(0, QUERY_HISTORY_LIMIT),
				})),
			clearHistory: () => set({ entries: [] }),
		}),
		{ name: "dbstudio-query-history" },
	),
);
