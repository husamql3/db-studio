import { lazy, Suspense, useState } from "react";
import { useHotkeys } from "react-hotkeys-hook";
import { toggleAssistant } from "@/stores/assistant-request.store";
import { useOverlayStore } from "@/stores/overlay.store";
import { ASSISTANT_HOTKEY } from "../utils/shortcut";

// The chat, its markdown renderer and its model client are a large share of the app's code, so
// they load when the assistant first opens instead of with every page.
export const preloadAssistant = () => import("./chat-sidebar");

const ChatSidebar = lazy(() =>
	preloadAssistant().then((module) => ({ default: module.ChatSidebar })),
);

/**
 * The assistant, mounted when it first opens and kept, so it animates closed and keeps the
 * conversation. Cmd/Ctrl+J toggles it from anywhere.
 */
export const AssistantSidebar = () => {
	const { isOverlayOpen } = useOverlayStore();
	const [mounted, setMounted] = useState(false);

	// Global, also from inputs and editors, so the chat closes from its own input. Monaco binds
	// neither Cmd+J nor Ctrl+J off macOS (Ctrl+J joins lines on macOS, where the hotkey is Cmd+J).
	useHotkeys(ASSISTANT_HOTKEY, toggleAssistant, {
		enableOnFormTags: true,
		enableOnContentEditable: true,
		preventDefault: true,
	});

	if (isOverlayOpen("ai-assistant.chat") && !mounted) setMounted(true);

	return (
		mounted && (
			<Suspense>
				<ChatSidebar />
			</Suspense>
		)
	);
};
