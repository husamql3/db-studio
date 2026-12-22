import { BrowserWindow, dialog, type OpenDialogOptions, ipcMain } from "electron";
import { PICK_DATABASE_FILE } from "./ipc";

const OPTIONS: OpenDialogOptions = {
	title: "Open a database file",
	properties: ["openFile"],
	filters: [
		{
			name: "SQLite or DuckDB",
			extensions: ["db", "sqlite", "sqlite3", "db3", "duckdb", "ddb"],
		},
		{ name: "All files", extensions: ["*"] },
	],
};

/**
 * Answers the connect form's Browse button (see preload.ts) with the native open dialog: the
 * chosen file's absolute path, or `null`. Only pages served from `origin` may ask.
 */
export const handleFileDialog = (origin: string) =>
	ipcMain.handle(PICK_DATABASE_FILE, async (event) => {
		if (!event.senderFrame?.url.startsWith(`${origin}/`)) return null;
		const window = BrowserWindow.fromWebContents(event.sender);

		const { canceled, filePaths } = window
			? await dialog.showOpenDialog(window, OPTIONS)
			: await dialog.showOpenDialog(OPTIONS);

		return canceled ? null : (filePaths[0] ?? null);
	});
