import type { DesktopBridge } from "@db-studio/shared/types";
import { contextBridge, ipcRenderer, webUtils } from "electron";
import { PICK_DATABASE_FILE } from "./ipc";

// The page's only reach into the desktop app: the connect form's file picker and the path of a
// file dropped on it. The window stays sandboxed and context-isolated.
contextBridge.exposeInMainWorld("dbStudioDesktop", {
	pickDatabaseFile: () => ipcRenderer.invoke(PICK_DATABASE_FILE),
	pathForFile: (file) => webUtils.getPathForFile(file),
} satisfies DesktopBridge);
