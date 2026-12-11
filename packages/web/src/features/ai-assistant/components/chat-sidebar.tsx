import { Button } from "@db-studio/ui/button";
import { SheetClose } from "@db-studio/ui/sheet";
import { Tooltip, TooltipContent, TooltipTrigger } from "@db-studio/ui/tooltip";
import { fetchServerSentEvents, useChat } from "@tanstack/ai-react";
import { Plus, Table2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { SheetSidebar } from "@/components/sheet-sidebar";
import { aiByok, HOSTED_AI_PROVIDER, useAiSettingsStore } from "@/features/settings";
import { useDatabaseEngine } from "@/hooks/use-database-engine";
import { useTablesList } from "@/hooks/use-tables-list";
import { chatUrl, getConnectionId, requestHeaders } from "@/shared/api";
import { useDatabaseStore } from "@/stores/database.store";
import { useOverlayStore } from "@/stores/overlay.store";
import { useActiveView } from "../hooks/use-active-view";
import { useAiQuota } from "../hooks/use-ai-quota";
import { useAssistantRequestStore } from "../stores/assistant-request.store";
import { conversationKey, useChatHistoryStore } from "../stores/chat-history.store";
import { starterSuggestions } from "../utils/starter-suggestions";
import { Conversation, ConversationContent, ConversationScrollButton } from "./conversation";
import { LoadingText } from "./loading-text";
import {
	Message,
	MessageBranch,
	MessageBranchContent,
	MessageContent,
	MessageResponse,
} from "./message";
import {
	PromptInput,
	PromptInputBody,
	PromptInputFooter,
	PromptInputSubmit,
	PromptInputTextarea,
} from "./prompt-input";
import { Reasoning, ReasoningContent, ReasoningTrigger } from "./reasoning";
import { Suggestion, Suggestions } from "./suggestion";

interface ChatController {
	clear: () => void;
	isLoading: boolean;
}

interface ChatSidebarContentProps {
	db: string;
	historyKey: string;
	onControllerReady: (controller: ChatController) => void;
}

// Keyed on `historyKey`, so each database gets its own chat client, seeded with the conversation
// saved for it. `useChat` hands later `body` and `forwardedProps` values to the same client, so
// settings and the open table change per message without restarting the conversation.
const ChatSidebarContent = ({
	db,
	historyKey,
	onControllerReady,
}: ChatSidebarContentProps) => {
	const [text, setText] = useState("");
	const [errorMessage, setErrorMessage] = useState<string | null>(null);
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

	const { messages, sendMessage, isLoading, clear, stop } = useChat({
		connection: fetchServerSentEvents(chatUrl(), () => ({ headers: requestHeaders() })),
		body: { db, includeSchema: includeSchemaInAiContext, ...sharedView },
		// Read once: the client takes initial messages only when it is created.
		initialMessages: useChatHistoryStore.getState().conversations[historyKey],
		byok: aiByok,
		forwardedProps: { provider, model },
		onError: (error) => setErrorMessage(error.message),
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

	useEffect(() => {
		onControllerReady({
			clear: () => {
				clear();
				setText("");
				setErrorMessage(null);
			},
			isLoading,
		});
	}, [clear, isLoading, onControllerReady]);

	const handleSubmit = (message: string) => {
		if (!message || isLoading) return;

		setErrorMessage(null);
		stopDraftingQuery();
		sendMessage(message);
		setText("");
	};

	const handleSuggestionClick = (suggestion: string) => {
		setErrorMessage(null);
		stopDraftingQuery();
		sendMessage(suggestion);
		setText("");
	};

	const handleStop = () => {
		stop();
		setText("");
	};

	const status = isLoading ? "streaming" : "ready";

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
							{messages.map((message) => {
								const thinkingParts = message.parts.filter((part) => part.type === "thinking");

								const textContent = message.parts.reduce<string>(
									(acc, part) => (part.type === "text" ? acc + (part.content ?? "") : acc),
									"",
								);

								const hasThinking = thinkingParts.length > 0;

								return (
									<MessageBranch
										defaultBranch={0}
										key={message.id}
									>
										<MessageBranchContent>
											<Message from={message.role === "user" ? "user" : "assistant"}>
												<div>
													{hasThinking && message.role === "assistant" && (
														<Reasoning duration={0}>
															<ReasoningTrigger />
															<ReasoningContent>
																{thinkingParts.map((part) => part.content).join("\n")}
															</ReasoningContent>
														</Reasoning>
													)}
													<MessageContent>
														<MessageResponse>{textContent}</MessageResponse>
													</MessageContent>
												</div>
											</Message>
										</MessageBranchContent>
									</MessageBranch>
								);
							})}

							{isLoading && (
								<MessageBranch defaultBranch={0}>
									<MessageBranchContent>
										<Message from="assistant">
											<MessageContent>
												<LoadingText>Thinking...</LoadingText>
											</MessageContent>
										</Message>
									</MessageBranchContent>
								</MessageBranch>
							)}
						</>
					)}
				</ConversationContent>
				<ConversationScrollButton />
			</Conversation>

			<div className="grid shrink-0 gap-4 pt-3">
				{errorMessage && (
					<div className="mx-4 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
						{errorMessage}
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
				{/* Not while the hosted quota is loading or unknown: only a quota the proxy reported. */}
				{!canSend && (provider !== HOSTED_AI_PROVIDER || quotaExhausted) && (
					<div className="mx-4 rounded-lg border p-3 text-sm">
						<p className="text-muted-foreground">
							{provider === HOSTED_AI_PROVIDER
								? "The hosted AI limit is exhausted. Add a personal Gemini key to continue."
								: `Add a ${provider} API key to use this provider.`}
						</p>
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
								onClick={() => handleSuggestionClick(suggestion)}
								suggestion={suggestion}
								size="lg"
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
					<PromptInput onSubmit={handleSubmit}>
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
								status={status}
								onClick={isLoading ? handleStop : undefined}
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
	const historyKey = selectedDatabase && conversationKey(getConnectionId(), selectedDatabase);
	const { rateLimit, hasPersonalKey, quotaUnavailable } = useAiQuota();
	const { stopDraftingQuery } = useAssistantRequestStore();

	const [controller, setController] = useState<ChatController | null>(null);
	const controllerSetterRef = useRef((next: ChatController) => setController(next));

	return (
		<SheetSidebar
			title="AI Assistant"
			cta={
				<div className="flex items-center gap-2">
					{rateLimit && !hasPersonalKey && !quotaUnavailable && (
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

					{selectedDatabase && controller && (
						<Button
							type="button"
							variant="outline"
							size="lg"
							onClick={controller.clear}
							disabled={controller.isLoading}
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
			open={isOverlayOpen("chat.assistant")}
			size="max-w-2xl!"
			contentClassName="p-0 flex flex-col h-[calc(100vh-4rem)] flex-1"
			onOpenChange={(open) => {
				if (!open) {
					closeOverlay("chat.assistant");
					stopDraftingQuery();
				}
			}}
		>
			{historyKey && selectedDatabase ? (
				<ChatSidebarContent
					key={historyKey}
					historyKey={historyKey}
					db={selectedDatabase}
					onControllerReady={controllerSetterRef.current}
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
