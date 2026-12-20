import path from "node:path";
import { app, BrowserWindow, shell } from "electron";

/** Linux only: #463 is a Linux report, and Windows keeps its menu bar for now. */
const hidesMenuBar = process.platform === "linux";

let installed = false;

const openOutside = (target: string) => {
	if (/^https?:/.test(target)) void shell.openExternal(target);
};

/**
 * The rules for every window the app shows, including one opened from another window: a target on
 * the app's own origin opens as an app window under the same rules, anything else goes to the
 * system browser. On Linux the window hides its menu bar until Alt is pressed.
 */
/** Installs the window rules once, for every window the app opens afterwards. */
export const installWindowRules = (url: string) => {
	if (installed) return;

	installed = true;

	const appOrigin = new URL(url).origin;
	const isApp = (target: string) => target.startsWith(`${appOrigin}/`);

	app.on("browser-window-created", (_event, window) => {
		if (hidesMenuBar) {
			window.setAutoHideMenuBar(true);
			window.setMenuBarVisibility(false);
		}

		const { webContents } = window;

		webContents.setWindowOpenHandler(({ url: target }) => {
			if (isApp(target)) return { action: "allow" };

			openOutside(target);

			return { action: "deny" };
		});
		webContents.on("will-navigate", (event, target) => {
			if (isApp(target)) return;

			event.preventDefault();
			openOutside(target);
		});
		webContents.on("will-redirect", (event, target) => {
			if (isApp(target)) return;

			event.preventDefault();
			openOutside(target);
		});
	});
};

export const createWindow = (url: string): BrowserWindow => {
	const window = new BrowserWindow({
		title: app.name,
		width: 1280,
		height: 820,
		minWidth: 900,
		minHeight: 600,
		show: false,
		backgroundColor: "#09090b",
		webPreferences: {
			contextIsolation: true,
			sandbox: true,
			nodeIntegration: false,
			preload: path.join(__dirname, "preload.cjs"),
		},
	});

	window.once("ready-to-show", () => window.show());

	void window.loadURL(url);

	return window;
};
