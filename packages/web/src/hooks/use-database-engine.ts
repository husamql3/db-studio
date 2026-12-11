import { DATABASE_ENGINES, type DatabaseEngine } from "@db-studio/shared/types";
import { useSyncExternalStore } from "react";
import { getActiveConnection, subscribeActiveConnection } from "@/shared/api";

/** The connection this tab's requests go to, or `null` before one is open. */
export const useActiveConnection = () =>
	useSyncExternalStore(subscribeActiveConnection, getActiveConnection);

/** The connected engine's registry entry, or `undefined` before a connection is known. */
export const useDatabaseEngine = (): DatabaseEngine | undefined => {
	const active = useActiveConnection();

	return active ? DATABASE_ENGINES[active.dbType] : undefined;
};
