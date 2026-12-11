import { create } from "zustand";
import { persist } from "zustand/middleware";

interface LastTableStore {
	/** The table id (`tableId()`) last opened, per `lastTableKey`. */
	lastTables: Record<string, string>;
	setLastTable: (key: string, id: string) => void;
}

/** Kept across visits, so coming back to a connection opens the table the user left off on. */
export const useLastTableStore = create<LastTableStore>()(
	persist(
		(set) => ({
			lastTables: {},
			setLastTable: (key, id) =>
				set(({ lastTables }) => ({ lastTables: { ...lastTables, [key]: id } })),
		}),
		{ name: "dbstudio-last-table" },
	),
);

/** A saved connection's database: another connection may have a database of the same name. */
export const lastTableKey = (savedConnectionId: string, database: string) =>
	`${savedConnectionId}:${database}`;
