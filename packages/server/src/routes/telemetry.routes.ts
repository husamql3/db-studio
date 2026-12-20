import { HEADERS } from "@db-studio/shared/constants";
import { telemetryPreferenceSchema } from "@db-studio/shared/types";
import { Elysia } from "elysia";
import {
	captureInstallationActive,
	getTelemetryConfig,
	resetTelemetryId,
	setTelemetryEnabled,
} from "@/observability.js";

export const telemetryRoutes = new Elysia({ prefix: "/telemetry" })
	.get("/config", ({ headers }) => {
		if (headers[HEADERS.GPC] === "1" || headers["sec-gpc"] === "1") {
			setTelemetryEnabled(false);
		}

		captureInstallationActive();

		return { data: getTelemetryConfig() };
	})
	.put(
		"/preference",
		({ body }) => {
			setTelemetryEnabled(body.enabled);

			return { data: getTelemetryConfig() };
		},
		{ body: telemetryPreferenceSchema },
	)
	.post("/reset", () => ({ data: { installationId: resetTelemetryId() } }));
