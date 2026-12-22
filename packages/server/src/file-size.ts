import { statSync } from "node:fs";

const UNITS = ["KB", "MB", "GB", "TB"];

export const formatFileSize = (bytes: number): string => {
	if (bytes < 1024) return `${bytes} B`;
	let size = bytes / 1024;
	let unit = 0;

	while (size >= 1024 && unit < UNITS.length - 1) {
		size /= 1024;
		unit++;
	}

	return `${size.toFixed(1)} ${UNITS[unit]}`;
};

/** The size of a database file; an empty path is an in-memory database. */
export const fileSize = (filePath: string): string => {
	if (!filePath) return "in-memory";

	try {
		return formatFileSize(statSync(filePath).size);
	} catch {
		return "N/A";
	}
};
