import type { DatabaseTypeSchema, TelemetryConfig } from "@db-studio/shared/types";
import type { PostHog } from "posthog-js";
import type { SectionId } from "@/lib/sections";

const OFFICIAL_POSTHOG_KEY = "phc_nxaQk54MWAehmL72J4gjVbrQCpbSTedMyHn3PvFxAhkd";

type AnalyticsEvent =
	| { event: "db_connected"; properties: { db_type: DatabaseTypeSchema } }
	| { event: "db_selected"; properties: { db_type: DatabaseTypeSchema } }
	| { event: "query_executed"; properties: { db_type: DatabaseTypeSchema } }
	| { event: "record_created"; properties: { db_type: DatabaseTypeSchema } }
	| { event: "record_updated"; properties: { db_type: DatabaseTypeSchema } }
	| { event: "record_deleted"; properties: { db_type: DatabaseTypeSchema } }
	| { event: "record_exported"; properties: { db_type: DatabaseTypeSchema; format: string } }
	| { event: "table_created"; properties: { db_type: DatabaseTypeSchema } }
	| { event: "column_added"; properties: { db_type: DatabaseTypeSchema } }
	| {
			event: "bulk_insert";
			properties: { db_type: DatabaseTypeSchema; format: "csv" | "json" | "excel" };
	  }
	| { event: "chat_opened"; properties: { db_type: DatabaseTypeSchema } }
	| { event: "table_viewed"; properties: { db_type: DatabaseTypeSchema } }
	| {
			event: "connection_error";
			properties: { db_type: DatabaseTypeSchema; status_bucket: "4xx" | "5xx" | "network" };
	  }
	| {
			event: "page_viewed";
			properties: { page: SectionId | "home" | "connect" };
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
	capture<E extends AnalyticsEvent["event"]>(
		event: E,
		properties: Extract<AnalyticsEvent, { event: E }>["properties"],
	): void {
		session?.client.capture(event, {
			...properties,
			source: "client",
			app_version: session.appVersion,
			$geoip_disable: false,
		});
	},
};
