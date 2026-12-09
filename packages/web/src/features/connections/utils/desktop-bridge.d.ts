/** What the desktop app's preload exposes to this page; absent in a browser. */
interface DesktopBridge {
	/** Opens the native file dialog; `null` when the user cancels. */
	pickDatabaseFile: () => Promise<string | null>;
	/** The absolute path of a dropped file. */
	pathForFile: (file: File) => string;
}

declare global {
	interface Window {
		dbStudioDesktop?: DesktopBridge;
	}
}

export {};
