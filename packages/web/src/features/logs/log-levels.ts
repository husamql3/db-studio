import type { ServerLogLevel } from "@db-studio/shared/types";

// Theme colours only: muted for routine lines, amber-500 for warnings as elsewhere in the
// app, destructive for failures.
export const LOG_LEVELS: Record<ServerLogLevel, { label: string; text: string; dot: string }> =
	{
		debug: { label: "debug", text: "text-muted-foreground/60", dot: "bg-muted-foreground/30" },
		info: { label: "info", text: "text-muted-foreground", dot: "bg-muted-foreground" },
		warning: { label: "warn", text: "text-amber-500", dot: "bg-amber-500" },
		error: { label: "error", text: "text-destructive", dot: "bg-destructive" },
		fatal: { label: "fatal", text: "text-destructive font-semibold", dot: "bg-destructive" },
	};

export const formatDuration = (ms: number) => {
	if (ms < 1000) return `${ms < 10 ? ms.toFixed(1) : Math.round(ms)} ms`;

	if (ms < 60_000) return `${(ms / 1000).toFixed(2)} s`;

	return `${Math.floor(ms / 60_000)}m ${Math.round((ms % 60_000) / 1000)}s`;
};

/** Over 1 s reads as slow and over 5 s as very slow, on every engine. */
export const durationTone = (ms: number) => {
	if (ms >= 5000) return "text-destructive";

	if (ms >= 1000) return "text-amber-500";

	return "text-muted-foreground/60";
};
