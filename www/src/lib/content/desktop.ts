import { SITE } from "@/lib/site";

/** The desktop installers each release attaches, as packages/desktop names them. */
export const DESKTOP_DOWNLOADS = {
	macArm64: {
		os: "macOS",
		platform: "macOS (Apple silicon)",
		file: "db-studio-mac-arm64.dmg",
	},
	macX64: { os: "macOS", platform: "macOS (Intel)", file: "db-studio-mac-x64.dmg" },
	windows: { os: "Windows", platform: "Windows (x64)", file: "db-studio-win-x64.exe" },
	deb: { os: "Linux", platform: "Debian, Ubuntu (x64)", file: "db-studio-linux-amd64.deb" },
	appImage: {
		os: "Linux",
		platform: "Other Linux (x64)",
		file: "db-studio-linux-x86_64.AppImage",
	},
};

export type DesktopDownload = (typeof DESKTOP_DOWNLOADS)[keyof typeof DESKTOP_DOWNLOADS];

export const DESKTOP_OS_LIST = [
	...new Set(Object.values(DESKTOP_DOWNLOADS).map(({ os }) => os)),
].join(", ");

export const downloadUrl = ({ file }: DesktopDownload) =>
	`${SITE.releases}/latest/download/${file}`;
