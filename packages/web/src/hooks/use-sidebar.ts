import { useSyncExternalStore } from "react";
import {
	type SidebarMode,
	usePersonalPreferencesStore,
} from "@/stores/personal-preferences.store";
import { isMac } from "@/utils/platform";

export const SIDEBAR_SHORTCUT = isMac ? "⌘B" : "Ctrl+B";

// Below this width (a browser beside a terminal) a pinned sidebar leaves the grid two columns.
const NARROW_QUERY = "(max-width: 959px)";

const subscribe = (callback: () => void) => {
	const query = window.matchMedia(NARROW_QUERY);
	query.addEventListener("change", callback);

	return () => query.removeEventListener("change", callback);
};

const isNarrowViewport = () => window.matchMedia(NARROW_QUERY).matches;

/**
 * The sidebar as the current window shows it. A narrow window never pins it: the sidebar starts
 * hidden and opens over the content, and the saved mode applies again once the window widens.
 */
export const useSidebar = () => {
	const isNarrow = useSyncExternalStore(subscribe, isNarrowViewport);

	const {
		sidebar: { width, mode: savedMode },
		narrowSidebarOpen,
		setSidebarMode,
		setNarrowSidebarOpen,
	} = usePersonalPreferencesStore();

	const mode: SidebarMode = isNarrow ? (narrowSidebarOpen ? "peek" : "hidden") : savedMode;

	const setMode = (next: SidebarMode) =>
		isNarrow ? setNarrowSidebarOpen(next !== "hidden") : setSidebarMode(next);

	return {
		width,
		mode,
		isNarrow,
		setMode,
		toggle: () => setMode(mode === "hidden" ? "pinned" : "hidden"),
	};
};
