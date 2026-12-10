/** What the desktop app's preload exposes to the page as `window.dbStudioDesktop`. */
export interface DesktopBridge {
	/** Opens the native file dialog; `null` when the user cancels. */
	pickDatabaseFile: () => Promise<string | null>;
	/** The absolute path of a dropped file. */
	pathForFile: (file: File) => string;
}
