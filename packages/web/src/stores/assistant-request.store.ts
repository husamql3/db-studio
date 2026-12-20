import { create } from "zustand";
import { posthogAnalytics } from "@/lib/posthog";
import { onConnectionReset } from "@/stores/connection-reset";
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

export const openAssistant = () => {
	const { isOverlayOpen, openOverlay } = useOverlayStore.getState();

	if (!isOverlayOpen("ai-assistant.chat")) posthogAnalytics.capture("chat_opened");

	openOverlay("ai-assistant.chat");
};

/** Opens the assistant and queues `prompt`; the chat sends it once it can. */
export const askAssistant = (prompt: string) => {
	useAssistantRequestStore.setState({ pendingPrompt: prompt, draftingQuery: false });
	openAssistant();
};

/** Opens the assistant with its input focused, sending nothing until the user describes the query. */
export const draftQueryWithAssistant = () => {
	useAssistantRequestStore.setState({ draftingQuery: true });
	openAssistant();
};

/** Opens the assistant, or closes it when it is open: the Cmd/Ctrl+J shortcut. */
export const toggleAssistant = () => {
	const overlays = useOverlayStore.getState();

	if (!overlays.isOverlayOpen("ai-assistant.chat")) {
		openAssistant();

		return;
	}

	overlays.closeOverlay("ai-assistant.chat");
	useAssistantRequestStore.getState().stopDraftingQuery();
};

onConnectionReset(() =>
	useAssistantRequestStore.setState({ pendingPrompt: null, draftingQuery: false }),
);
