import { Button } from "@db-studio/ui/button";
import { SheetClose } from "@db-studio/ui/sheet";
import { Tooltip, TooltipContent, TooltipTrigger } from "@db-studio/ui/tooltip";
import { fetchServerSentEvents, useChat } from "@tanstack/ai-react";
import { Plus, Table2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { SheetSidebar } from "@/components/sheet-sidebar";
import { useDatabaseEngine } from "@/hooks/use-database-engine";
import { useTablesList } from "@/hooks/use-tables-list";
import { chatUrl, getActiveConnection, requestHeaders } from "@/shared/api";
import { useAssistantRequestStore } from "@/stores/assistant-request.store";
import { useDatabaseStore } from "@/stores/database.store";
import { useOverlayStore } from "@/stores/overlay.store";
import { useActiveView } from "../hooks/use-active-view";
import { useAiQuota } from "../hooks/use-ai-quota";
import { aiProviderOption, useAiSettingsStore } from "../stores/ai-settings.store";
import { conversationKey, useChatHistoryStore } from "../stores/chat-history.store";
import { aiByok } from "../utils/byok";
import { starterSuggestions } from "../utils/starter-suggestions";
import { Conversation, ConversationContent, ConversationScrollButton } from "./conversation";
import { Message, MessageContent, MessageResponse } from "./message";
import {
	PromptInput,
	PromptInputBody,
	PromptInputFooter,
	PromptInputSubmit,
	PromptInputTextarea,
} from "./prompt-input";
import { Reasoning } from "./reasoning";
import { Shimmer } from "./shimmer";
import { Suggestion, Suggestions } from "./suggestion";

// Keyed on `historyKey`, so each database gets its own chat client, seeded with the conversation
// saved for it. `useChat` hands later `body` and `forwardedProps` values to the same client, so
// settings and the open table change per message without restarting the conversation.
const ChatSidebarContent = ({ db, historyKey }: { db: string; historyKey: string }) => {
	const [text, setText] = useState("");
	const { openOverlay } = useOverlayStore();

	const { pendingPrompt, consumePrompt, draftingQuery, stopDraftingQuery } =
		useAssistantRequestStore();

	const textareaRef = useRef<HTMLTextAreaElement>(null);
	const dataModel = useDatabaseEngine()?.dataModel ?? "relational";
	const { tablesList = [] } = useTablesList();

	const suggestions = starterSuggestions(
		dataModel,
		tablesList.map((table) => table.tableName),
	);

	const { includeSchemaInAiContext, model } = useAiSettingsStore();

	const {
		provider,
		isByokReady,
		usesHostedQuota,
		quotaUnavailable,
		quotaExhausted,
		refetchRateLimit,
		canSend,
	} = useAiQuota();

	// The open table is schema metadata, so it is shared only while the schema is.
	const activeView = useActiveView();
	const sharedView = includeSchemaInAiContext ? activeView : {};
	const { activeTable, activeSchema } = sharedView;

	const providerLabel = aiProviderOption(provider)?.label;

	// Not while the hosted quota is loading or unknown: only a quota the proxy reported.
	const cannotSendReason =
		canSend || !isByokReady
			? undefined
			: !usesHostedQuota
				? `Add a ${providerLabel} API key to use this provider.`
				: quotaExhausted
					? `The hosted AI limit is exhausted. Add a personal ${providerLabel} key to continue.`
					: undefined;

	const { messages, sendMessage, isLoading, error, stop } = useChat({
		connection: fetchServerSentEvents(chatUrl, () => ({ headers: requestHeaders() })),
		body: { db, includeSchema: includeSchemaInAiContext, ...sharedView },
		// Read once: the client takes initial messages only when it is created.
		initialMessages: useChatHistoryStore.getState().conversations[historyKey],
		byok: aiByok,
		forwardedProps: { provider, model },
		onFinish: () => {
			// Only the hosted provider spends the shared quota. React Query's manual
			// `refetch()` runs even while the query is disabled, so refetching
			// unconditionally would hit /chat/limit on every BYOK response too.
			if (usesHostedQuota) void refetchRateLimit();
		},
	});

	// Hold a queued prompt until the chat can actually send it. Consuming it while
	// BYOK is still initialising or the quota is exhausted would drop the prompt.
	useEffect(() => {
		if (!pendingPrompt || isLoading || !isByokReady || !canSend) return;
		consumePrompt();
		sendMessage(pendingPrompt);
	}, [canSend, consumePrompt, isByokReady, isLoading, pendingPrompt, sendMessage]);

	useEffect(() => {
		useChatHistoryStore.getState().saveConversation(historyKey, messages);
	}, [historyKey, messages]);

	// The sheet mounts this content each time it opens, so this puts the cursor in the input on
	// every open, and again when a "Generate with AI" request arrives while it is already open.
	// Radix leaves focus where it is when it is already inside the sheet.
	useEffect(() => {
		textareaRef.current?.focus();
	}, [draftingQuery]);

	const send = (message: string) => {
		if (!message || isLoading || !canSend) return;

		stopDraftingQuery();
		void sendMessage(message);
		setText("");
	};

	const handleStop = () => {
		stop();
		setText("");
	};

	return (
		<div className="relative flex size-full flex-col divide-y overflow-hidden">
			<Conversation>
				<ConversationContent>
					{messages.length === 0 ? (
						<div className="flex items-center justify-center h-full text-muted-foreground">
							<div className="text-center space-y-2">
								<p className="text-lg font-medium">Start a new conversation</p>
								<p className="text-sm">Ask me anything to get started</p>
							</div>
						</div>
					) : (
						<>
							{messages.map((message, index) => {
								const thinking = message.parts
									.flatMap((part) => (part.type === "thinking" ? [part.content] : []))
									.join("\n");

								const answer = message.parts
									.flatMap((part) => (part.type === "text" ? [part.content] : []))
									.join("");

								const isThinking =
									isLoading &&
									index === messages.length - 1 &&
									message.parts.at(-1)?.type === "thinking";

								return (
									<Message
										key={message.id}
										from={message.role === "user" ? "user" : "assistant"}
									>
										<div>
											{thinking && message.role === "assistant" && (
												<Reasoning isStreaming={isThinking}>{thinking}</Reasoning>
											)}
											<MessageContent>
												<MessageResponse>{answer}</MessageResponse>
											</MessageContent>
										</div>
									</Message>
								);
							})}

							{isLoading && (
								<Message from="assistant">
									<MessageContent>
										<Shimmer className="font-medium">Thinking...</Shimmer>
									</MessageContent>
								</Message>
							)}
						</>
					)}
				</ConversationContent>
				<ConversationScrollButton />
			</Conversation>

			<div className="grid shrink-0 gap-4 pt-3">
				{error && (
					<div className="mx-4 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
						{error.message}
					</div>
				)}
				{!canSend && quotaUnavailable && (
					<div className="mx-4 rounded-lg border p-3 text-sm">
						<p className="text-muted-foreground">
							AI service is currently unreachable. Check your internet connection or proxy
							settings.
						</p>
						<Button
							type="button"
							variant="outline"
							size="sm"
							className="mt-2"
							onClick={() => void refetchRateLimit()}
						>
							Retry
						</Button>
					</div>
				)}
				{cannotSendReason && (
					<div className="mx-4 rounded-lg border p-3 text-sm">
						<p className="text-muted-foreground">{cannotSendReason}</p>
						<Button
							type="button"
							variant="outline"
							size="sm"
							className="mt-2"
							onClick={() => openOverlay("settings.app")}
						>
							Open settings
						</Button>
					</div>
				)}
				{messages.length === 0 && canSend && (
					<Suggestions className="px-4">
						{suggestions.map((suggestion) => (
							<Suggestion
								key={suggestion}
								onClick={() => send(suggestion)}
							>
								{suggestion}
							</Suggestion>
						))}
					</Suggestions>
				)}

				<div className="w-full px-4 pb-4">
					{activeTable && (
						<p className="mb-2 flex items-center gap-1.5 text-muted-foreground">
							<Table2 className="size-3.5" />
							Viewing
							<span className="font-medium text-foreground">
								{activeSchema ? `${activeSchema}.${activeTable}` : activeTable}
							</span>
						</p>
					)}
					<PromptInput onSubmit={() => send(text)}>
						<PromptInputBody>
							<PromptInputTextarea
								ref={textareaRef}
								onChange={(event) => setText(event.target.value)}
								value={text}
								placeholder={
									draftingQuery
										? "Describe the query you need: what to find, filter, or change..."
										: "Type a message..."
								}
							/>
						</PromptInputBody>

						<PromptInputFooter>
							<PromptInputSubmit
								className="h-8!"
								isStreaming={isLoading}
								onStop={handleStop}
								// While a reply streams this is Stop, which must work even if the quota just ran out.
								disabled={!isLoading && !canSend}
							/>
						</PromptInputFooter>
					</PromptInput>
				</div>
			</div>
		</div>
	);
};

export const ChatSidebar = () => {
	const { isOverlayOpen, closeOverlay } = useOverlayStore();
	const { selectedDatabase } = useDatabaseStore();

	const historyKey =
		selectedDatabase &&
		conversationKey(getActiveConnection()?.connectionId ?? null, selectedDatabase);

	const { rateLimit, quotaUnavailable } = useAiQuota();
	const { stopDraftingQuery } = useAssistantRequestStore();
	const [chatNumber, setChatNumber] = useState(0);

	return (
		<SheetSidebar
			title="AI Assistant"
			cta={
				<div className="flex items-center gap-2">
					{rateLimit && !quotaUnavailable && (
						<Tooltip>
							<TooltipTrigger asChild>
								<span className="text-xs px-2 py-1 cursor-default text-muted-foreground">
									{rateLimit.remaining}/{rateLimit.limit}
								</span>
							</TooltipTrigger>
							<TooltipContent side="bottom">
								<p>{rateLimit.remaining} messages remaining</p>
							</TooltipContent>
						</Tooltip>
					)}

					{selectedDatabase && (
						<Button
							type="button"
							variant="outline"
							size="lg"
							onClick={() => {
								// A new chat starts empty: drop the saved conversation the remount would restore.
								if (historyKey)
									useChatHistoryStore.getState().saveConversation(historyKey, []);
								setChatNumber((count) => count + 1);
							}}
						>
							<Plus className="size-4 mr-1" />
							New Chat
						</Button>
					)}

					<SheetClose asChild>
						<Button
							type="button"
							variant="ghost"
							size="icon-lg"
							aria-label="Close AI Assistant"
						>
							<X />
						</Button>
					</SheetClose>
				</div>
			}
			// The X sits in the header row, beside New Chat, instead of overlapping it.
			closeButton={false}
			// Non-modal, so the runner stays usable beside the chat: working there must not close it.
			modal={false}
			onFocusOutside={(event) => event.preventDefault()}
			onPointerDownOutside={(event) => event.preventDefault()}
			open={isOverlayOpen("ai-assistant.chat")}
			size="max-w-2xl!"
			contentClassName="p-0 flex flex-col h-[calc(100vh-4rem)] flex-1"
			onOpenChange={(open) => {
				if (!open) {
					closeOverlay("ai-assistant.chat");
					stopDraftingQuery();
				}
			}}
		>
			{historyKey && selectedDatabase ? (
				<ChatSidebarContent
					key={`${chatNumber}:${historyKey}`}
					historyKey={historyKey}
					db={selectedDatabase}
				/>
			) : (
				<div className="flex items-center justify-center h-full text-muted-foreground p-8">
					<div className="text-center space-y-2">
						<p className="text-lg font-medium">No database selected</p>
						<p className="text-sm">Select a database from the sidebar to start chatting.</p>
					</div>
				</div>
			)}
		</SheetSidebar>
	);
};
