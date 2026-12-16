import type {
	ConnectionSummarySchemaType,
	ConnectionsStateSchemaType,
	ConnectUrlSchemaType,
	DiscoveredConnectionSchemaType,
} from "@db-studio/shared/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { toast } from "sonner";
import {
	connectDiscoveredConnection,
	connectSampleDatabase,
	connectSavedConnection,
	connectUrl,
	dismissStartupFailure,
	getConnectionId,
	getConnections,
	getDiscoveredConnections,
	resetSampleDatabase,
	retryStartupConnection,
	setConnectionId,
	type ApiError,
	apiErrorMessage,
} from "@/shared/api";
import { connectionKeys } from "@/shared/query/keys";
import { resetConnectionState } from "@/stores/connection-reset";

/** Whether this tab took the connection the server first named; once per page load. */
let hasAdoptedConnection = false;

/** How often the app asks again while the DB Studio server cannot be reached. */
export const SERVER_RECONNECT_INTERVAL_MS = 3_000;

/**
 * The saved connections and the one this tab has open. Refetched on focus to notice that the
 * server restarted and closed it, and every few seconds while the server cannot be reached.
 */
export const useConnections = () => {
	const { data, isLoading, isFetching, error, errorUpdateCount, refetch } = useQuery({
		queryKey: connectionKeys.state(),
		queryFn: async () => {
			const state = (await getConnections()).data.data;

			// The first answer names this tab's connection, or the latest for a new tab. Adopted
			// here, before the app renders and sends database requests.
			if (!hasAdoptedConnection) {
				hasAdoptedConnection = true;
				setConnectionId(state.active?.connectionId ?? null);
			}

			return state;
		},
		refetchOnWindowFocus: true,
		refetchInterval: (query) =>
			query.state.status === "error" ? SERVER_RECONNECT_INTERVAL_MS : false,
		staleTime: 0,
	});

	return {
		connections: data?.connections ?? [],
		active: data?.active ?? null,
		startupFailure: data?.startupFailure ?? null,
		isLoading,
		// A refetch of a query that never loaded drops its error until it settles, so a failed load
		// stays unreachable through each reconnect attempt instead of flashing back to loading.
		isServerUnreachable: error !== null || (data === undefined && errorUpdateCount > 0),
		isReconnecting: isFetching,
		error,
		reconnect: refetch,
	};
};

/** Databases the server found in its working directory and on default local ports. */
export const useDiscoveredConnections = () => {
	const { data } = useQuery({
		queryKey: connectionKeys.discovered(),
		queryFn: async () => (await getDiscoveredConnections()).data.data,
	});

	return { discovered: data ?? [] };
};

export const READ_ONLY_REASON = "This connection is read-only";

/** Whether this tab's connection is a read-only session, so the app offers no writes. */
export const useIsReadOnlyConnection = () => useConnections().active?.readOnly ?? false;

/** Whether this tab has the bundled sample database open, under whatever name the user gave it. */
export const useIsSampleConnection = () => {
	const { connections, active } = useConnections();

	return connections.some((c) => c.isSample && c.id === active?.id);
};

/**
 * Drops everything cached for the previous database, including unsaved edits and open sheets, and
 * starts over at `/`. Query tabs stay.
 */
const useResetToConnection = () => {
	const queryClient = useQueryClient();
	const navigate = useNavigate();

	return async (state: ConnectionsStateSchemaType) => {
		setConnectionId(state.active?.connectionId ?? null);
		// A focus refetch still in flight would answer for the previous connection after this.
		await queryClient.cancelQueries({ queryKey: connectionKeys.state() });
		queryClient.removeQueries({
			predicate: (query) => query.queryKey[0] !== connectionKeys.state()[0],
		});
		queryClient.setQueryData(connectionKeys.state(), state);
		resetConnectionState();
		void navigate({ to: "/", search: {} });
	};
};

export const useConnect = () => {
	const resetTo = useResetToConnection();
	const queryClient = useQueryClient();
	const { active } = useConnections();

	// The pasted URL's test in flight, so Cancel can stop waiting for it.
	const urlTest = useRef<AbortController | null>(null);

	const urlMutation = useMutation<
		ConnectionsStateSchemaType,
		ApiError,
		{ data: ConnectUrlSchemaType; signal: AbortSignal }
	>({
		mutationFn: async ({ data, signal }) => (await connectUrl(data, signal)).data.data,
		onSuccess: resetTo,
	});

	// Leaving the form (another connection opened) stops the wait, so a late answer cannot switch.
	useEffect(() => () => urlTest.current?.abort(), []);

	const savedMutation = useMutation<
		ConnectionsStateSchemaType,
		ApiError,
		ConnectionSummarySchemaType
	>({
		mutationFn: async ({ id }) => (await connectSavedConnection(id)).data.data,
		onSuccess: resetTo,
	});

	const discoveredMutation = useMutation<ConnectionsStateSchemaType, ApiError, string>({
		mutationFn: async (id) => (await connectDiscoveredConnection(id)).data.data,
		onSuccess: resetTo,
	});

	const sampleMutation = useMutation<ConnectionsStateSchemaType, ApiError>({
		mutationFn: async () => (await connectSampleDatabase()).data.data,
		onSuccess: resetTo,
	});

	const resetSampleMutation = useMutation<ConnectionsStateSchemaType, ApiError>({
		mutationFn: async () => (await resetSampleDatabase()).data.data,
		onSuccess: resetTo,
		// The server closes the sample before reseeding, so a failed reset can leave this tab on a
		// closed connection; refetching lets the connection watcher notice.
		onError: () => void queryClient.invalidateQueries({ queryKey: connectionKeys.state() }),
	});

	/** A pasted URL: the test runs behind a loading toast; a failure also shows under the field. */
	const connectPastedUrl = (data: ConnectUrlSchemaType) => {
		const test = new AbortController();
		urlTest.current = test;

		return toast.promise(urlMutation.mutateAsync({ data, signal: test.signal }), {
			loading: "Connecting…",
			success: "Connected",
			error: (error: ApiError) =>
				test.signal.aborted
					? "Connection cancelled"
					: active
						? `${apiErrorMessage(error, "Failed to connect")}. Still on the previous connection.`
						: apiErrorMessage(error, "Failed to connect"),
		});
	};

	/**
	 * Stops waiting for the pasted URL. The server finishes its test on its own, closing what it
	 * opened if the test fails, and holds up no other open meanwhile.
	 */
	const cancelConnectUrl = () => {
		urlTest.current?.abort();
		urlMutation.reset();
	};

	/** One click on a saved connection: the test runs behind a loading toast. */
	const connectSaved = (connection: ConnectionSummarySchemaType) =>
		toast.promise(savedMutation.mutateAsync(connection), {
			loading: `Connecting to ${connection.name}…`,
			success: `Connected to ${connection.name}`,
			error: (error: ApiError) =>
				active
					? `${apiErrorMessage(error, "Failed to connect")}. Still on the previous connection.`
					: apiErrorMessage(error, "Failed to connect"),
		});

	/** One click on a URL found in a `.env` file or a database file in the project. */
	const connectDiscovered = ({
		id,
		label,
	}: Extract<DiscoveredConnectionSchemaType, { kind: "url" }>) =>
		toast.promise(discoveredMutation.mutateAsync(id), {
			loading: `Connecting to ${label}…`,
			success: `Connected to ${label}`,
			error: (error: ApiError) =>
				active
					? `${apiErrorMessage(error, "Failed to connect")}. Still on the previous connection.`
					: apiErrorMessage(error, "Failed to connect"),
		});

	/** The bundled SQLite shop, seeded on first use, so there is something to explore. */
	const connectSample = () =>
		toast.promise(sampleMutation.mutateAsync(), {
			loading: "Opening the sample database…",
			success: "Connected to the sample database",
			error: (error: ApiError) => apiErrorMessage(error, "Failed to open the sample database"),
		});

	/** Seeds the sample again over the user's edits and opens it. */
	const resetSample = () =>
		toast.promise(resetSampleMutation.mutateAsync(), {
			loading: "Resetting the sample database…",
			success: "Sample database reset",
			error: (error: ApiError) =>
				apiErrorMessage(error, "Failed to reset the sample database"),
		});

	return {
		connectUrl: connectPastedUrl,
		cancelConnectUrl,
		isConnectingUrl: urlMutation.isPending,
		urlError: urlMutation.error
			? apiErrorMessage(urlMutation.error, "Failed to connect")
			: null,
		clearUrlError: urlMutation.reset,
		connectSaved,
		connectDiscovered,
		isConnectingDiscovered: discoveredMutation.isPending,
		connectSample,
		isConnectingSample: sampleMutation.isPending,
		resetSample,
		isResettingSample: resetSampleMutation.isPending,
	};
};

/** The database URL from `.env` or the shell that did not open at startup, to retry or dismiss. */
export const useStartupFailure = () => {
	const { startupFailure } = useConnections();
	const queryClient = useQueryClient();
	const resetTo = useResetToConnection();

	const retryMutation = useMutation<ConnectionsStateSchemaType, ApiError>({
		mutationFn: async () => (await retryStartupConnection()).data.data,
		onSuccess: resetTo,
		// The server keeps the new reason, which replaces the one shown.
		onError: () => void queryClient.invalidateQueries({ queryKey: connectionKeys.state() }),
	});

	const dismissMutation = useMutation<ConnectionsStateSchemaType, ApiError>({
		mutationFn: async () => (await dismissStartupFailure()).data.data,
		onSuccess: (state) => queryClient.setQueryData(connectionKeys.state(), state),
	});

	const retry = () =>
		toast.promise(retryMutation.mutateAsync(), {
			loading: "Connecting…",
			success: "Connected",
			error: (error: ApiError) => apiErrorMessage(error, "Failed to connect"),
		});

	const dismiss = () =>
		toast.promise(dismissMutation.mutateAsync(), {
			error: (error: ApiError) => apiErrorMessage(error, "Failed to dismiss"),
		});

	return { startupFailure, retry, isRetrying: retryMutation.isPending, dismiss };
};

/**
 * This tab's connection is gone: the server restarted, or closed it to switch read-only. Its
 * cached data belongs to that database, so it starts over on the one the server now offers (none
 * after a close: the Connect page) and says why.
 */
export const useConnectionChangeWatcher = () => {
	const { active, connections, startupFailure, isLoading } = useConnections();
	const resetTo = useResetToConnection();
	const seen = useRef<string | null | undefined>(undefined);
	const connectionId = active?.connectionId ?? null;

	useEffect(() => {
		// Nothing loaded yet is not a connection: the first answer must not read as a switch.
		if (isLoading) return;
		const previous = seen.current;
		seen.current = connectionId;

		if (
			previous === undefined ||
			previous === connectionId ||
			connectionId === getConnectionId()
		) {
			return;
		}

		void resetTo({ connections, active, startupFailure });
		const name = connections.find((c) => c.id === active?.id)?.name;
		toast.info(
			name
				? `Connection changed to ${name}`
				: active
					? "The connection changed"
					: "The connection was closed",
		);
	}, [isLoading, connectionId, connections, active, startupFailure, resetTo]);
};
