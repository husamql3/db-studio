export const DEFAULTS = {
	PORT: 3333,
	VAR_NAME: "DATABASE_URL",
	/**
	 * URL namespace for all HTTP API routes. The API and the SPA are served
	 * from the same origin in self-hosted mode, so the API is mounted under
	 * this prefix to keep it from colliding with client-side (SPA) routes such
	 * as `/table/:name` on a page refresh. See db-studio#214.
	 */
	API_PREFIX: "/api",
};

/** Progress for a slow connection in both the terminal and the Connect page. */
export const slowConnectionHint = (seconds: number) =>
	seconds >= 3 ? `(${seconds}s) Hosted databases can take time to wake up` : "";

/** The PostHog project the server's and the web app's events go to. */
export const POSTHOG = {
	key: "phc_nxaQk54MWAehmL72J4gjVbrQCpbSTedMyHn3PvFxAhkd",
	host: "https://eu.i.posthog.com",
};

/** The properties every PostHog event carries, from the server and the web app alike. */
export const posthogProperties = (source: "server" | "client", appVersion: string) => ({
	source,
	app_version: appVersion,
	// posthog-node leaves out the location unless an event asks for it.
	$geoip_disable: false,
});

/** The release Sentry files the server's and the web app's reports and source maps under. */
export const sentryRelease = (version: string) => `db-studio@${version}`;

/** The Sentry organization the server's and the web app's release builds upload source maps to. */
export const SENTRY_UPLOAD = {
	org: "husamql3",
	url: "https://de.sentry.io",
	sourcemaps: { filesToDeleteAfterUpload: "dist/**/*.map" },
	silent: true,
};
