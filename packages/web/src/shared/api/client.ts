import { DEFAULTS, HEADERS } from "@db-studio/shared/constants";
import type {
	ApiError as ApiErrorBody,
	ConnectionsStateSchemaType,
} from "@db-studio/shared/types";
import axios, {
	type AxiosError,
	type AxiosInstance,
	type AxiosResponse,
	type InternalAxiosRequestConfig,
} from "axios";
import { randomUuid } from "@/utils/random-uuid";

const CONNECTION_ID_KEY = "dbstudio-connection-id";

/** The open connection this tab works with. Per tab: another tab can work with another one. */
export type ActiveConnection = NonNullable<ConnectionsStateSchemaType["active"]>;

/** `undefined` until this tab adopts the connection the server first names. */
let active: ActiveConnection | null | undefined;
const activeListeners = new Set<() => void>();

export const getActiveConnection = () => active;

export const subscribeActiveConnection = (listener: () => void) => {
	activeListeners.add(listener);

	return () => {
		activeListeners.delete(listener);
	};
};

/**
 * Headers for one request. The server adopts the request ID, so its log line and error report
 * name the same request, and answers from the named connection. Until this tab adopts one, that
 * is the connection it had before a reload.
 */
export const requestHeaders = () => {
	const headers: Record<string, string> = { [HEADERS.REQUEST_ID]: randomUuid() };

	const connectionId =
		active === undefined ? sessionStorage.getItem(CONNECTION_ID_KEY) : active?.connectionId;

	if (connectionId) headers[HEADERS.CONNECTION_ID] = connectionId;

	return headers;
};

/** What every failed request rejects with; `status` is absent when no response arrived. */
export type ApiError = Error & {
	status?: number;
	details?: string;
	/** The ID the request was sent with, which the server log and error report carry too. */
	requestId?: string;
};

/** The server's details when it sent any, else the error message, else `fallback`. */
export const apiErrorMessage = (
	error: Error & { details?: string },
	fallback: string,
): string => error.details || error.message || fallback;

/**
 * Sees every request the app sends. Telemetry and the development log subscribe at startup, so
 * the transport depends on neither.
 */
export type RequestWatcher = {
	/** The request as sent, with its request ID header. */
	sent?: (config: InternalAxiosRequestConfig) => void;
	answered?: (response: AxiosResponse, durationMs: number) => void;
	failed?: (error: AxiosError, durationMs: number) => void;
};

const watchers: RequestWatcher[] = [];

export const watchRequests = (watcher: RequestWatcher): void => {
	watchers.push(watcher);
};

const startTimes = new WeakMap<InternalAxiosRequestConfig, number>();

const elapsed = (config: InternalAxiosRequestConfig | undefined) =>
	Math.round(performance.now() - ((config && startTimes.get(config)) ?? 0));

/** A `responseType: "blob"` request (an export) gets its JSON error body as a Blob. */
const errorBody = async (
	data: ApiErrorBody | Blob | undefined,
): Promise<Partial<ApiErrorBody> | undefined> => {
	if (!(data instanceof Blob)) return data;

	try {
		return JSON.parse(await data.text());
	} catch {
		// Not the server's JSON error (a proxy's page, say): the status text has to do.
		return undefined;
	}
};

const setupInterceptors = (instance: AxiosInstance) => {
	instance.interceptors.request.use((config) => {
		config.headers.set(requestHeaders());
		startTimes.set(config, performance.now());

		for (const watcher of watchers) watcher.sent?.(config);

		return config;
	});

	instance.interceptors.response.use(
		(response) => {
			const duration = elapsed(response.config);

			for (const watcher of watchers) watcher.answered?.(response, duration);

			return response;
		},
		async (error: AxiosError<ApiErrorBody | Blob>) => {
			const duration = elapsed(error.config);

			for (const watcher of watchers) watcher.failed?.(error, duration);

			const data = await errorBody(error.response?.data);

			const apiError: ApiError = Object.assign(
				new Error(data?.error ?? error.message ?? "An error occurred"),
				{
					status: error.response?.status,
					details: data?.details,
					requestId:
						data?.requestId ?? error.config?.headers.get(HEADERS.REQUEST_ID)?.toString(),
				},
			);

			return Promise.reject(apiError);
		},
	);

	return instance;
};

const DEV_API_ORIGIN = "https://api.db-studio.localhost";

const getBaseUrl = (): string => {
	if (import.meta.env.VITE_API_URL) return import.meta.env.VITE_API_URL;

	if (
		import.meta.env.DEV &&
		typeof window !== "undefined" &&
		window.location?.hostname.endsWith(".localhost") &&
		window.location.port
	) {
		return `${window.location.protocol}//api.db-studio.localhost:${window.location.port}`;
	}

	if (import.meta.env.DEV) return DEV_API_ORIGIN;

	return globalThis.location?.origin ?? DEV_API_ORIGIN;
};

export const apiBaseUrl = `${getBaseUrl()}${DEFAULTS.API_PREFIX}`;

export const rootApi = setupInterceptors(axios.create({ baseURL: apiBaseUrl }));

/** Scoped to the active connection's engine routes. */
export const api = setupInterceptors(axios.create({ baseURL: apiBaseUrl }));

// Engine routes require a `db` query parameter, empty until a database is selected.
api.interceptors.request.use((config) => {
	config.params = { ...config.params, db: config.params?.db ?? "" };

	return config;
});

/** Points every request at `next`: its connection ID, and its engine's routes for `api`. */
export const setActiveConnection = (next: ActiveConnection | null): void => {
	active = next;

	if (next) {
		sessionStorage.setItem(CONNECTION_ID_KEY, next.connectionId);
		api.defaults.baseURL = `${apiBaseUrl}/${next.dbType}`;
	} else {
		sessionStorage.removeItem(CONNECTION_ID_KEY);
	}

	for (const listener of activeListeners) listener();
};
