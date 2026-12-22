import type { TelemetryConfig } from "@db-studio/shared/types";
import { initPosthog } from "@/lib/posthog";
import { initSentry } from "@/lib/sentry";
import { fetchTelemetryConfig } from "@/shared/api";

const globalPrivacyControl = () =>
	// SAFETY: `globalPrivacyControl` is not in TypeScript's DOM types yet; browsers without it leave it undefined.
	(navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true;

const start = async (): Promise<TelemetryConfig | undefined> => {
	let config: TelemetryConfig;

	try {
		config = (await fetchTelemetryConfig(globalPrivacyControl())).data.data;
	} catch {
		// A server that cannot say whether telemetry is on gets none.
		return undefined;
	}

	if (config.enabled) await Promise.all([initPosthog(config), initSentry(config)]);

	return config;
};

let started: Promise<TelemetryConfig | undefined> | undefined;

/** Asks the server whether telemetry is on, then starts PostHog and Sentry; once per page load. */
export const initTelemetry = () => (started ??= start());
