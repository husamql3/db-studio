import { contextBridge, ipcRenderer, webUtils } from "electron";

// The page's only reach into the desktop app (`window.dbStudioDesktop`): the connect form's file
// picker and the path of a file dropped on it. The window stays sandboxed and context-isolated.
contextBridge.exposeInMainWorld("dbStudioDesktop", {
	pickDatabaseFile: (): Promise<string | null> =>
		ipcRenderer.invoke("db-studio:pick-database-file"),
	pathForFile: (file: File) => webUtils.getPathForFile(file),
});
