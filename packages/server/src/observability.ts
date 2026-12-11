import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir, platform } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { DEFAULTS, operationName, sentryRelease } from "@db-studio/shared/constants";
import {
	DATABASE_TYPES,
	type DatabaseTypeSchema,
	type TelemetryConfig,
} from "@db-studio/shared/types";
import * as Sentry from "@sentry/node";
import { PostHog } from "posthog-node";
import { stateDir } from "@/config.js";
import { currentRequestId, diagnosticErrorFor, errorFields } from "@/operational-log.js";
import packageJson from "../package.json" with { type: "json" };

type DurationBucket = "under_100ms" | "100ms_1s" | "1s_5s" | "over_5s";

type Outcome = "success" | "client_error" | "server_error";

type TelemetryState = {
	installationId: string;
	enabled: boolean;
	lastActiveAt?: string;
};

type ServerEvent =
	| { event: "installation_active"; properties: { runtime: string; os: string } }
	| {
			event: "server_operation";
			properties: {
				operation: string;
				method: string;
				outcome: Outcome;
				duration_bucket: DurationBucket;
				db_type?: DatabaseTypeSchema;
			};
	  };

/** What `initServerObservability` reports with; the official project keys by default. */
export type TelemetryOptions = {
	/** `DB_STUDIO_TELEMETRY=0` turns telemetry off whatever the stored preference says. */
	enabled: boolean;
	sentryDsn?: string;
	posthogKey?: string;
	posthogHost?: string;
};

const telemetryStatePath = () => path.join(stateDir(), "telemetry.json");

/** Where the state lived before it moved to the state directory; read once to keep an opt-out. */
const legacyTelemetryStatePath = () => {
	const base =
		process.env.DB_STUDIO_DATA_DIR ??
		process.env.XDG_STATE_HOME ??
		(process.platform === "win32"
			? process.env.LOCALAPPDATA
			: path.join(homedir(), ".local", "state"));

	return path.join(base || path.join(homedir(), ".db-studio"), "db-studio", "telemetry.json");
};

const writeState = (value: TelemetryState): void => {
	try {
		const file = telemetryStatePath();
		mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
		writeFileSync(file, JSON.stringify(value), { encoding: "utf8", mode: 0o600 });
	} catch {
		// Telemetry persistence is best-effort and cannot affect the product.
	}
};

const createState = (): TelemetryState => ({ installationId: randomUUID(), enabled: true });

const readStateFile = (file: string): TelemetryState | undefined => {
	try {
		if (existsSync(file)) {
			const value = JSON.parse(readFileSync(file, "utf8")) as Partial<TelemetryState>;

			if (typeof value.installationId === "string" && typeof value.enabled === "boolean") {
				return {
					installationId: value.installationId,
					enabled: value.enabled,
					lastActiveAt:
						typeof value.lastActiveAt === "string" ? value.lastActiveAt : undefined,
				};
			}
		}
	} catch {
		// A damaged local telemetry file must never prevent DB Studio from starting.
	}

	return undefined;
};

const readState = (): TelemetryState => {
	const saved = readStateFile(telemetryStatePath());

	if (saved) return saved;

	const value = readStateFile(legacyTelemetryStatePath()) ?? createState();
	writeState(value);

	return value;
};

let state: TelemetryState | undefined;
let posthog: PostHog | undefined;

/** Set by `initServerObservability`; until then, as in tests, nothing is reported. */
let options: TelemetryOptions = { enabled: false };

const OFFICIAL_SENTRY_DSN =
	"https://a1e890d1105f1f27fcb1dbead71c30dd@o4509725125181440.ingest.de.sentry.io/4512040493383760";

const OFFICIAL_POSTHOG_KEY = "phc_nxaQk54MWAehmL72J4gjVbrQCpbSTedMyHn3PvFxAhkd";
const currentState = (): TelemetryState => (state ??= readState());

const isTelemetryEnabled = (): boolean => options.enabled && currentState().enabled;

export const getTelemetryConfig = () =>
	({
		enabled: isTelemetryEnabled(),
		installationId: currentState().installationId,
		appVersion: packageJson.version,
	}) satisfies TelemetryConfig;

export const setTelemetryEnabled = (enabled: boolean): void => {
	state = { ...currentState(), enabled };
	writeState(state);

	if (enabled) {
		void posthog?.enable();
		initServerObservability(options);
	} else {
		void posthog?.disable();
		void Sentry.close(500);
	}
};

export const resetTelemetryId = (): string => {
	state = { ...currentState(), installationId: randomUUID(), lastActiveAt: undefined };
	writeState(state);

	return state.installationId;
};

export const durationBucket = (durationMs: number): DurationBucket => {
	if (durationMs < 100) return "under_100ms";

	if (durationMs < 1_000) return "100ms_1s";

	if (durationMs < 5_000) return "1s_5s";

	return "over_5s";
};

export const outcomeForStatus = (status: number): Outcome => {
	if (status >= 500) return "server_error";

	if (status >= 400) return "client_error";

	return "success";
};

const DB_TYPE_PATH = new RegExp(
	`^${DEFAULTS.API_PREFIX}/(${DATABASE_TYPES.join("|")})(?=/|$)`,
);

/** Paths outside the API report as "other". */
export const operationForRequest = (method: string, pathname: string): string =>
	pathname.startsWith(`${DEFAULTS.API_PREFIX}/`)
		? operationName(method, pathname.slice(DEFAULTS.API_PREFIX.length))
		: operationName(method, undefined);

export const databaseTypeForRequest = (pathname: string): DatabaseTypeSchema | undefined =>
	pathname.match(DB_TYPE_PATH)?.[1] as DatabaseTypeSchema | undefined;

export const initServerObservability = (telemetry: TelemetryOptions): void => {
	options = telemetry;

	if (!isTelemetryEnabled()) return;
	const sentryDsn = telemetry.sentryDsn ?? OFFICIAL_SENTRY_DSN;

	if (
		sentryDsn &&
		(!Sentry.isInitialized() || Sentry.getClient()?.getOptions().enabled === false)
	) {
		Sentry.init({
			dsn: sentryDsn,
			release: sentryRelease(packageJson.version),
			tracesSampleRate: 0.1,
			sendDefaultPii: false,
			defaultIntegrations: false,
			beforeSend(event) {
				delete event.request;
				// The random, resettable installation ID PostHog already uses, so Sentry
				// can count affected installations without knowing who they are.
				event.user = { id: currentState().installationId };
				delete event.breadcrumbs;
				// Defaults to the machine's hostname, which is often its owner's name.
				delete event.server_name;

				return event;
			},
			beforeSendSpan(span) {
				return {
					...span,
					data: Object.fromEntries(
						Object.entries(span.data ?? {}).filter(([key]) => key.startsWith("db_studio.")),
					),
				};
			},
		});
	}

	const posthogKey = telemetry.posthogKey ?? OFFICIAL_POSTHOG_KEY;

	if (posthogKey && !posthog) {
		posthog = new PostHog(posthogKey, {
			host: telemetry.posthogHost ?? "https://eu.i.posthog.com",
			flushAt: 20,
			flushInterval: 10_000,
			requestTimeout: 2_000,
		});
	}
};

/** Sends the events and errors still queued, before the process exits. */
export const flushServerObservability = () =>
	Promise.allSettled([posthog?.shutdown(2_000), Sentry.close(2_000)]);

export const captureServerEvent = (event: ServerEvent): void => {
	if (!isTelemetryEnabled() || !posthog) return;
	posthog.capture({
		distinctId: currentState().installationId,
		event: event.event,
		properties: {
			...event.properties,
			source: "server",
			app_version: packageJson.version,
			$geoip_disable: false,
		},
	});
};

export const captureInstallationActive = (): void => {
	if (!isTelemetryEnabled()) return;
	const current = currentState();
	const lastActive = current.lastActiveAt ? Date.parse(current.lastActiveAt) : 0;

	if (Date.now() - lastActive < 86_400_000) return;
	state = { ...current, lastActiveAt: new Date().toISOString() };
	writeState(state);
	captureServerEvent({
		event: "installation_active",
		properties: { runtime: `node-${process.versions.node.split(".")[0]}`, os: platform() },
	});
};

/** Built only from fixed vocabulary, so it is safe to send and reads as the issue title. */
const sanitizedError = (error: unknown, errorType: string, message: string): Error => {
	const sanitized = new Error(message);
	sanitized.name = errorType;

	if (error instanceof Error && error.stack) {
		// npx installs under the home directory, whose path names the account. ESM
		// frames name it as a file URL, with forward slashes and percent-encoding.
		const home = homedir();
		const forwardSlashed = home.replaceAll("\\", "/");

		// A decoded home ending in % is a prefix of its longer %25-encoded form.
		const homeForms = home
			? [
					home,
					forwardSlashed,
					pathToFileURL(home, {
						windows: path.win32.isAbsolute(home) && !path.posix.isAbsolute(home),
					}).pathname.replace(/^\/(?=[a-z]:\/)/i, ""),
				].sort((a, b) => b.length - a.length)
			: [];

		const frames = error.stack
			.split("\n")
			.slice(1)
			.filter((line) => /^\s*at\s/.test(line))
			.map((line) => homeForms.reduce((frame, form) => frame.replaceAll(form, "~"), line));

		sanitized.stack = [`${errorType}: ${message}`, ...frames].join("\n");
	}

	return sanitized;
};

export const captureServerError = (
	error: unknown,
	{
		operation,
		status,
		dbType,
	}: { operation: string; status: number; dbType?: DatabaseTypeSchema },
): void => {
	if (!isTelemetryEnabled() || status < 500) return;
	const { error_type: errorType, error_code: errorCode } = errorFields(error);
	const requestId = currentRequestId();
	const message = `${operation} failed with ${status}${errorCode ? ` ${errorCode}` : ""}`;

	const tags: Record<string, string> = {
		operation,
		source: "server",
		release: packageJson.version,
		status: String(status),
	};

	if (dbType) tags.db_type = dbType;

	tags.error_type = errorType;

	if (errorCode) tags.error_code = errorCode;

	if (requestId) tags.request_id = requestId;

	Sentry.captureException(sanitizedError(diagnosticErrorFor(error), errorType, message), {
		tags,
		fingerprint: [operation, String(status), errorType, errorCode ?? "unknown"],
	});
};

export const startServerSpan = <T>(
	operation: string,
	dbType: DatabaseTypeSchema | undefined,
	callback: () => T,
): T => {
	const attributes: Record<string, string> = { "db_studio.operation": operation };

	if (dbType) attributes["db_studio.db_type"] = dbType;

	return Sentry.startSpan({ name: operation, op: "http.server", attributes }, callback);
};
