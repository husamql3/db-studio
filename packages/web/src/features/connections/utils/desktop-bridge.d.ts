import type { DesktopBridge } from "@db-studio/shared/types";

declare global {
	interface Window {
		/** Absent in a browser. */
		dbStudioDesktop?: DesktopBridge;
	}
}
