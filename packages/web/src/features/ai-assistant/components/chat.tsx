import { Button } from "@db-studio/ui/button";
import { Kbd } from "@db-studio/ui/kbd";
import { Tooltip, TooltipContent, TooltipTrigger } from "@db-studio/ui/tooltip";
import { cn } from "@db-studio/ui/utils";
import { Sparkles } from "lucide-react";
import { lazy, Suspense, useState } from "react";
import { useHotkeys } from "react-hotkeys-hook";
import { posthogAnalytics } from "@/lib/posthog";
import { useDatabaseStore } from "@/stores/database.store";
import { useOverlayStore } from "@/stores/overlay.store";
import { useAiQuota } from "../hooks/use-ai-quota";
import { toggleAssistant } from "../stores/assistant-request.store";
import { ASSISTANT_HOTKEY, ASSISTANT_SHORTCUT_LABEL } from "../utils/shortcut";

// The chat, its markdown renderer and its model client are a large share of the app's code, so
// they load when the assistant first opens instead of with every page.
const loadChatSidebar = () => import("./chat-sidebar");

const ChatSidebar = lazy(() =>
	loadChatSidebar().then((module) => ({ default: module.ChatSidebar })),
);

export const Chat = () => {
	const { openOverlay, isOverlayOpen } = useOverlayStore();
	// Once opened, the assistant stays mounted so it can animate closed and keep the conversation.
	const [assistantMounted, setAssistantMounted] = useState(false);

	if (isOverlayOpen("chat.assistant") && !assistantMounted) setAssistantMounted(true);
	const { dbType } = useDatabaseStore();

	// Global, also from inputs and editors, so the chat closes from its own input. Monaco binds
	// neither Cmd+J nor Ctrl+J off macOS (Ctrl+J joins lines on macOS, where the hotkey is Cmd+J).
	useHotkeys(ASSISTANT_HOTKEY, toggleAssistant, {
		enableOnFormTags: true,
		enableOnContentEditable: true,
		preventDefault: true,
	});

	const {
		provider,
		hasPersonalKey,
		usesHostedQuota,
		rateLimit,
		remaining,
		isLoadingRateLimit,
		errorRateLimit,
	} = useAiQuota();

	const limit = rateLimit?.limit ?? 0;

	const getIndicatorColor = () => {
		if (hasPersonalKey) return "bg-emerald-500";

		if (isLoadingRateLimit || errorRateLimit) return "bg-zinc-500";

		if (!usesHostedQuota) return "bg-red-500";

		if (remaining === 0) return "bg-red-500";

		if (remaining <= 5) return "bg-yellow-500";

		return "bg-emerald-500";
	};

	const indicatorColor = getIndicatorColor();

	return (
		<>
			<Tooltip>
				<TooltipTrigger asChild>
					<Button
						variant="ghost"
						className="rounded-none size-12 relative text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors"
						aria-label="Open AI assistant"
						onPointerEnter={loadChatSidebar}
						onFocus={loadChatSidebar}
						onClick={() => {
							openOverlay("chat.assistant");

							if (dbType) posthogAnalytics.capture("chat_opened", { db_type: dbType });
						}}
					>
						<Sparkles className="size-5" />
						<span
							data-testid="chat-status-indicator"
							className={cn(
								"absolute top-2 right-2 h-2 w-2 rounded-full ring-2 ring-background",
								indicatorColor,
							)}
						/>
					</Button>
				</TooltipTrigger>
				<TooltipContent
					side="right"
					className="text-xs"
				>
					<div className="flex items-center gap-2">
						{hasPersonalKey ? (
							<p>AI Assistant · personal {provider} key</p>
						) : !isLoadingRateLimit && !errorRateLimit ? (
							remaining > 0 ? (
								<p>
									{remaining}/{limit} messages remaining
								</p>
							) : (
								<p>AI Assistant</p>
							)
						) : (
							<p>AI status unavailable</p>
						)}
						<Kbd>{ASSISTANT_SHORTCUT_LABEL}</Kbd>
					</div>
				</TooltipContent>
			</Tooltip>

			{assistantMounted && (
				<Suspense>
					<ChatSidebar />
				</Suspense>
			)}
		</>
	);
};
