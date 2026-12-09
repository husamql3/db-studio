import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { onConnectionReset } from "@/stores/connection-reset";

interface RunnerDraftStore {
	/** The unsaved `/runner` scratchpad text; null until typed or after it is saved. */
	draft: string | null;
	setDraft: (draft: string | null) => void;
}

/** Kept for this tab, so leaving the runner and coming back restores the scratchpad. */
export const useRunnerDraftStore = create<RunnerDraftStore>()(
	persist(
		(set) => ({
			draft: null,
			setDraft: (draft) => set({ draft }),
		}),
		{ name: "dbstudio-runner-draft", storage: createJSONStorage(() => sessionStorage) },
	),
);

onConnectionReset(() => useRunnerDraftStore.setState({ draft: null }));
