import { app, dialog } from "electron";
import { autoUpdater } from "electron-updater";
import type { Logger } from "./log";

/**
 * GitHub Releases auto-update on Windows and Linux. On Linux electron-updater picks its updater
 * from the `package-type` file electron-builder writes: the AppImage replaces itself, and the
 * `.deb` downloads the new `.deb` and installs it with dpkg. macOS stays off: Squirrel.Mac
 * refuses to install updates into an unsigned app, so the updater would download a release and
 * then fail to apply it. Enable darwin together with code signing.
 */
export const setupAutoUpdater = (log: Logger): void => {
	if (!app.isPackaged || process.platform === "darwin") return;
	autoUpdater.autoDownload = true;
	autoUpdater.autoInstallOnAppQuit = true;
	autoUpdater.logger = {
		info: (message: unknown) => log.info("updater", String(message)),
		warn: (message: unknown) => log.warn("updater", String(message)),
		error: (message: unknown) => log.error("updater", String(message)),
		debug: () => {},
	};

	autoUpdater.on("update-downloaded", async (info) => {
		const { response } = await dialog.showMessageBox({
			type: "info",
			buttons: ["Restart now", "Later"],
			defaultId: 0,
			cancelId: 1,
			message: `${app.name} ${info.version} is ready to install`,
			detail: "Restart to apply the update. It will otherwise install when you quit.",
		});

		if (response === 0) autoUpdater.quitAndInstall();
	});

	autoUpdater.checkForUpdates().catch((error: unknown) => {
		log.warn("updater", error instanceof Error ? error.message : String(error));
	});
};
