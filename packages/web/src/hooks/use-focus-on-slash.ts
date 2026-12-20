import type { RefObject } from "react";
import { useHotkeys } from "react-hotkeys-hook";

/**
 * Pressing `/` outside a text field focuses `ref`.
 *
 * - `useKey`: match the typed character. By default react-hotkeys-hook matches `event.code`
 *   (`"Slash"`), which never equals `"/"`, so the shortcut never fired.
 * - `ignoreModifiers`: layouts such as Turkish Q and German type `/` with Shift.
 * - Inputs and textareas keep typing `/` (form tags are skipped by default). Monaco's input is a
 *   plain div under EditContext, so it is skipped by class, as are Cmd/Ctrl shortcuts.
 */
export const useFocusOnSlash = (ref: RefObject<HTMLInputElement | null>) =>
	useHotkeys("/", () => ref.current?.focus(), {
		useKey: true,
		ignoreModifiers: true,
		preventDefault: true,
		ignoreEventWhen: (event) =>
			event.metaKey ||
			event.ctrlKey ||
			(event.target instanceof Element && event.target.closest(".monaco-editor") !== null),
	});
