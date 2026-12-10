import { create } from "zustand";
import { useOverlayStore } from "@/stores/overlay.store";

interface AssistantRequestStore {
	pendingPrompt: string | null;
	/** Set when the assistant was opened to wait for the user's query goal. */
	draftingQuery: boolean;
	consumePrompt: () => void;
	stopDraftingQuery: () => void;
}

export const useAssistantRequestStore = create<AssistantRequestStore>()((set) => ({
	pendingPrompt: null,
	draftingQuery: false,
	consumePrompt: () => set({ pendingPrompt: null }),
	stopDraftingQuery: () => set({ draftingQuery: false }),
}));

/** Opens the assistant and queues `prompt`; the chat sends it once it can. */
export const askAssistant = (prompt: string) => {
	useAssistantRequestStore.setState({ pendingPrompt: prompt, draftingQuery: false });
	useOverlayStore.getState().openOverlay("chat.assistant");
};

/** Opens the assistant with its input focused, sending nothing until the user describes the query. */
export const draftQueryWithAssistant = () => {
	useAssistantRequestStore.setState({ draftingQuery: true });
	useOverlayStore.getState().openOverlay("chat.assistant");
};

/** Opens the assistant, or closes it when it is open: the Cmd/Ctrl+J shortcut. */
export const toggleAssistant = () => {
	const overlays = useOverlayStore.getState();

	if (!overlays.isOverlayOpen("chat.assistant")) {
		overlays.openOverlay("chat.assistant");

		return;
	}

	overlays.closeOverlay("chat.assistant");
	useAssistantRequestStore.getState().stopDraftingQuery();
};
