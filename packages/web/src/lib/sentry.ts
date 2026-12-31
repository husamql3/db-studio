import {
	apiPathParts,
	DEFAULTS,
	HEADERS,
	operationName,
	sentryRelease,
} from "@db-studio/shared/constants";
import type { TelemetryConfig } from "@db-studio/shared/types";
import { SECTIONS } from "@/lib/sections";
import { type RequestWatcher, watchRequests } from "@/shared/api";

type Sentry = Pick<typeof import("@sentry/react"), "addBreadcrumb" | "captureException">;

const API_PATH = new RegExp(`${DEFAULTS.API_PREFIX}(/\\S*)`, "g");

/** An engine's API path keeps only its resource: what follows names a table or a key. */
const scrubApiPath = (path: string, relative: string): string => {
	const { dbType, resource } = apiPathParts(relative);

	return dbType && resource ? `${DEFAULTS.API_PREFIX}/${resource}` : path;
};

/** App paths whose second segment names a table or a saved query. */
const APP_ID_PATH = new RegExp(
	`/(${SECTIONS.filter((section) => section.idParam)
		.map((section) => section.id)
		.join("|")})/[^/\\s]+`,
	"g",
);

const OFFICIAL_SENTRY_DSN =
	"https://c1a01551ba00da0aee2c5e9c977906e7@o4509725125181440.ingest.de.sentry.io/4512040493318224";

/** Family and major version only, e.g. `safari-18`; the full user agent is never sent. */
const browserTag = (): string => {
	// Edge and Opera also carry a Chrome token, so they are checked first.
	const families = [
		["Edg", "edge"],
		["OPR", "opera"],
		["Firefox", "firefox"],
		["Chrome", "chrome"],
		["Version", "safari"],
	];

	for (const [token, family] of families) {
		const major = navigator.userAgent.match(new RegExp(`${token}/(\\d+)`))?.[1];

		if (major) return `${family}-${major}`;
	}

	return "other";
};

const isStackFrame = (line: string): boolean => /^\s*at\s/.test(line);

/**
 * A breadcrumb for every request, named by operation, and a report for each one that never
 * reached the server. The server reports the ones it answered with an error itself.
 */
export const requestReporter = (sentry: Sentry): RequestWatcher => ({
	sent(config) {
		sentry.addBreadcrumb({
			category: "db_studio.http",
			data: {
				operation: operationName(config.method, config.url),
				method: config.method?.toUpperCase(),
				request_id: config.headers.get(HEADERS.REQUEST_ID)?.toString(),
			},
			level: "info",
		});
	},

	failed(error) {
		if (error.response) return;
		const operation = operationName(error.config?.method, error.config?.url);
		const requestId = error.config?.headers.get(HEADERS.REQUEST_ID)?.toString();

		const errorCode =
			typeof error.code === "string" && /^[A-Z0-9_]{2,32}$/.test(error.code)
				? error.code
				: "unknown";

		const reportedMessage = `${operation} did not reach the server (${errorCode})`;
		const reportedError = new Error(reportedMessage);
		reportedError.name = "AxiosError";

		if (error.stack) {
			const frames = error.stack.split("\n").slice(1).filter(isStackFrame);
			reportedError.stack = [`AxiosError: ${reportedMessage}`, ...frames].join("\n");
		}

		const tags: Record<string, string> = {
			source: "client",
			error_kind: "network",
			operation,
			error_code: errorCode,
		};

		if (requestId) tags.request_id = requestId;

		sentry.captureException(reportedError, {
			tags,
			fingerprint: ["network", operation, errorCode],
		});
	},
});

/**
 * Loaded once telemetry turns out to be enabled, which keeps the SDK off the startup path;
 * requests before that leave no breadcrumb.
 */
export const initSentry = async ({ installationId }: TelemetryConfig): Promise<void> => {
	const dsn = import.meta.env.VITE_SENTRY_DSN ?? OFFICIAL_SENTRY_DSN;

	if (!dsn || import.meta.env.DEV) return;

	const sentry = await import("@sentry/react");
	sentry.init({
		dsn,
		environment: import.meta.env.MODE,
		release: sentryRelease(import.meta.env.VITE_APP_VERSION),
		// Browser extensions and userscripts throw on this page too; only the app's own scripts report.
		allowUrls: [`${window.location.origin}/assets/`],
		integrations: [sentry.browserTracingIntegration()],
		tracesSampleRate: 0.1,
		sendDefaultPii: false,
		beforeSend(event) {
			delete event.request;
			// The random, resettable installation ID PostHog already uses, so Sentry
			// can count affected installations without knowing who they are.
			event.user = { id: installationId };
			delete event.message;
			delete event.contexts;
			delete event.extra;
			event.tags = { ...event.tags, browser: browserTag() };
			event.breadcrumbs = event.breadcrumbs
				?.filter((breadcrumb) => breadcrumb.category === "db_studio.http")
				.map((breadcrumb) => ({
					category: breadcrumb.category,
					level: breadcrumb.level,
					timestamp: breadcrumb.timestamp,
					data: {
						operation: breadcrumb.data?.operation,
						method: breadcrumb.data?.method,
						request_id: breadcrumb.data?.request_id,
					},
				}));

			// Only the network report builds its message from fixed vocabulary; any
			// other message may quote a table or database name.
			if (event.tags?.error_kind !== "network") {
				for (const exception of event.exception?.values ?? [])
					exception.value = "Client error";
			}

			return event;
		},
		beforeSendSpan(span) {
			const description = span.description
				?.replace(/[?#].*$/, "")
				.replace(API_PATH, scrubApiPath)
				.replace(APP_ID_PATH, "/$1/:id");

			return { ...span, description, data: {} };
		},
		beforeSendTransaction(event) {
			if (event.transaction) {
				event.transaction = event.transaction.replace(APP_ID_PATH, "/$1/:id");
			}

			return event;
		},
	});
	watchRequests(requestReporter(sentry));
};
