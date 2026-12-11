import { lazy, Suspense, useState } from "react";
import { useOverlayStore } from "@/stores/overlay.store";

// The chat, its markdown renderer and its model client are a large share of the app's code, so
// they load when the assistant first opens instead of with every page.
export const preloadAssistant = () => import("./chat-sidebar");

const ChatSidebar = lazy(() =>
	preloadAssistant().then((module) => ({ default: module.ChatSidebar })),
);

/** The assistant, mounted when it first opens and kept, so it animates closed and keeps the conversation. */
export const AssistantSidebar = () => {
	const { isOverlayOpen } = useOverlayStore();
	const [mounted, setMounted] = useState(false);

	if (isOverlayOpen("ai-assistant.chat") && !mounted) setMounted(true);

	return (
		mounted && (
			<Suspense>
				<ChatSidebar />
			</Suspense>
		)
	);
};
