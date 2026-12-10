import { create } from "zustand";
import { onConnectionReset } from "@/stores/connection-reset";

const RECENT_TABLES_MAX = 5;

interface RecentTablesStore {
	/** Table ids (`tableId()`) per database, most recently visited first. */
	recentTables: Record<string, string[]>;
	visitTable: (database: string, id: string) => void;
}

export const useRecentTablesStore = create<RecentTablesStore>()((set) => ({
	recentTables: {},
	visitTable: (database, id) =>
		set(({ recentTables }) => ({
			recentTables: {
				...recentTables,
				[database]: [id, ...(recentTables[database] ?? []).filter((t) => t !== id)].slice(
					0,
					RECENT_TABLES_MAX,
				),
			},
		})),
}));

onConnectionReset(() =>
	useRecentTablesStore.setState(useRecentTablesStore.getInitialState(), true),
);
