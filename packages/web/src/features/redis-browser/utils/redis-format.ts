export const formatBytes = (bytes: number | null): string => {
	if (bytes === null) return "—";

	if (bytes < 1_024) return `${bytes} B`;

	if (bytes < 1_048_576) return `${(bytes / 1_024).toFixed(1)} KiB`;

	return `${(bytes / 1_048_576).toFixed(1)} MiB`;
};

/** A TTL in its largest unit, rounded up, for the key list. */
export const formatTtl = (ttlMs: number): string => {
	if (ttlMs < 0) return "gone";

	if (ttlMs < 1_000) return `${ttlMs}ms`;

	if (ttlMs < 60_000) return `${Math.ceil(ttlMs / 1_000)}s`;

	if (ttlMs < 3_600_000) return `${Math.ceil(ttlMs / 60_000)}m`;

	return `${Math.ceil(ttlMs / 3_600_000)}h`;
};

/** A TTL in its two largest units, for the key header. */
export const formatDuration = (ms: number): string => {
	const seconds = Math.max(0, Math.ceil(ms / 1_000));

	if (seconds < 60) return `${seconds}s`;
	const minutes = Math.floor(seconds / 60);

	if (minutes < 60) return `${minutes}m ${seconds % 60}s`;
	const hours = Math.floor(minutes / 60);

	if (hours < 24) return `${hours}h ${minutes % 60}m`;

	return `${Math.floor(hours / 24)}d ${hours % 24}h`;
};

/** The TTL a "TTL in seconds" input asks for; empty is persistent. */
export const ttlMsFromSeconds = (seconds: string): number | null =>
	seconds ? Number(seconds) * 1_000 : null;
