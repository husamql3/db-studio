import { isMac } from "@/utils/platform";

/** Toggles the assistant: Cmd+J on Apple platforms, Ctrl+J elsewhere. */
export const ASSISTANT_HOTKEY = "mod+j";

export const ASSISTANT_SHORTCUT_LABEL = isMac ? "⌘J" : "Ctrl+J";
