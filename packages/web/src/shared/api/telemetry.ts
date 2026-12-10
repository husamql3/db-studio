import { HEADERS } from "@db-studio/shared/constants";
import type { BaseResponse, TelemetryConfig } from "@db-studio/shared/types";
import { rootApi } from "./client";

/** `globalPrivacyControl` makes the server turn telemetry off before it answers. */
export const fetchTelemetryConfig = (globalPrivacyControl: boolean) =>
	rootApi.get<BaseResponse<TelemetryConfig>>("/telemetry/config", {
		headers: globalPrivacyControl ? { [HEADERS.GPC]: "1" } : undefined,
	});
