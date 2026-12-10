import { z } from "zod";

/** What GET /telemetry/config and PUT /telemetry/preference answer. */
export type TelemetryConfig = {
	enabled: boolean;
	installationId: string;
	appVersion: string;
};

export const telemetryPreferenceSchema = z.object({ enabled: z.boolean() }).strict();
