import { create } from "zustand";
import { posthogAnalytics } from "@/lib/posthog";
import { onConnectionReset } from "@/stores/connection-reset";

interface DatabaseStore {
	selectedDatabase: string | null;
	setSelectedDatabase: (database: string | null) => void;
}

export const useDatabaseStore = create<DatabaseStore>()((set) => ({
	selectedDatabase: null,
	setSelectedDatabase: (database) => {
		set({ selectedDatabase: database });

		if (database) posthogAnalytics.capture("db_selected");
	},
}));

onConnectionReset(() => useDatabaseStore.setState(useDatabaseStore.getInitialState(), true));
