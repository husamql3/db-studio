import { create } from "zustand";
import { posthogAnalytics } from "@/lib/posthog";
import { onConnectionReset } from "@/stores/connection-reset";
import { useDatabaseStore } from "@/stores/database.store";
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

/** Opens the assistant. */
export const openAssistant = () => {
	const { isOverlayOpen, openOverlay } = useOverlayStore.getState();
	const { dbType } = useDatabaseStore.getState();

	if (!isOverlayOpen("chat.assistant") && dbType) {
		posthogAnalytics.capture("chat_opened", { db_type: dbType });
	}

	openOverlay("chat.assistant");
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

onConnectionReset(() =>
	useAssistantRequestStore.setState({ pendingPrompt: null, draftingQuery: false }),
);
