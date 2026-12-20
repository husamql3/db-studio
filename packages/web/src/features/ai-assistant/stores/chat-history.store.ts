import type { UIMessage } from "@tanstack/ai-react";
import { create } from "zustand";

interface ChatHistoryStore {
	/** Each database's conversation, keyed by `conversationKey`. Kept for the tab's lifetime. */
	conversations: Record<string, UIMessage[]>;
	saveConversation: (key: string, messages: UIMessage[]) => void;
}

export const useChatHistoryStore = create<ChatHistoryStore>()((set) => ({
	conversations: {},
	saveConversation: (key, messages) =>
		set((state) => ({ conversations: { ...state.conversations, [key]: messages } })),
}));

/** A database's conversation key; the connection ID keeps same-named databases apart. */
export const conversationKey = (connectionId: string | null, db: string) =>
	`${connectionId ?? "default"}:${db}`;
