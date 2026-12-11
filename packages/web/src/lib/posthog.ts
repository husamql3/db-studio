import type { TelemetryConfig } from "@db-studio/shared/types";
import type { PostHog } from "posthog-js";
import type { SectionId } from "@/lib/sections";
import { getActiveConnection } from "@/shared/api";

const OFFICIAL_POSTHOG_KEY = "phc_nxaQk54MWAehmL72J4gjVbrQCpbSTedMyHn3PvFxAhkd";

/** Each event's own properties; every event also carries the active connection's engine. */
type AnalyticsEvents = {
	db_connected: void;
	db_selected: void;
	query_executed: void;
	record_created: void;
	record_updated: void;
	record_deleted: void;
	record_exported: { format: string };
	table_created: void;
	column_added: void;
	bulk_insert: { format: "csv" | "json" | "excel" };
	chat_opened: void;
	table_viewed: void;
	connection_error: { status_bucket: "4xx" | "5xx" | "network" };
	page_viewed: { page: SectionId | "home" | "connect" };
};

let session: { client: PostHog; appVersion: string } | undefined;

/** Loads the client once telemetry turns out to be enabled, which keeps it off the startup path. */
export const initPosthog = async ({ installationId, appVersion }: TelemetryConfig) => {
	const key = import.meta.env.VITE_POSTHOG_KEY ?? OFFICIAL_POSTHOG_KEY;

	if (!key) return;

	const client = (await import("posthog-js")).default;
	client.init(key, {
		api_host: import.meta.env.VITE_POSTHOG_HOST ?? "https://eu.i.posthog.com",
		person_profiles: "identified_only",
		autocapture: false,
		capture_pageview: false,
		capture_pageleave: false,
		disable_session_recording: true,
		persistence: "memory",
		loaded: () => client.identify(installationId),
	});
	session = { client, appVersion };
};

export const posthogAnalytics = {
	capture<E extends keyof AnalyticsEvents>(
		event: E,
		...[properties]: AnalyticsEvents[E] extends void ? [] : [AnalyticsEvents[E]]
	): void {
		session?.client.capture(event, {
			...properties,
			db_type: getActiveConnection()?.dbType,
			source: "client",
			app_version: session.appVersion,
			$geoip_disable: false,
		});
	},
};
