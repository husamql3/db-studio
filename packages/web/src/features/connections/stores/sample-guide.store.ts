import { create } from "zustand";
import { persist } from "zustand/middleware";

export type SampleGuideStep = "filter" | "join" | "visualize";

interface SampleGuideStore {
	dismissed: boolean;
	/** The steps tried at least once; they show a check. */
	done: SampleGuideStep[];
	dismiss: () => void;
	complete: (step: SampleGuideStep) => void;
}

/** The sample database's first-session strip, remembered across sessions on this browser. */
export const useSampleGuideStore = create<SampleGuideStore>()(
	persist(
		(set) => ({
			dismissed: false,
			done: [],
			dismiss: () => set({ dismissed: true }),
			complete: (step) =>
				set((state) => (state.done.includes(step) ? state : { done: [...state.done, step] })),
		}),
		{ name: "dbstudio-sample-guide" },
	),
);
