import type {
	ConnectionSummarySchemaType,
	ConnectionsStateSchemaType,
	ConnectUrlSchemaType,
	DiscoveredConnectionSchemaType,
} from "@db-studio/shared/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { createElement, useEffect, useRef } from "react";
import { toast } from "sonner";
import { useActiveConnection, useDatabaseEngine } from "@/hooks/use-database-engine";
import { posthogAnalytics } from "@/lib/posthog";
import {
	connectDiscoveredConnection,
	connectSampleDatabase,
	connectSavedConnection,
	connectUrl,
	dismissStartupFailure,
	getActiveConnection,
	getConnections,
	getDiscoveredConnections,
	resetSampleDatabase,
	retryStartupConnection,
	setActiveConnection,
	type ApiError,
	apiErrorMessage,
} from "@/shared/api";
import { connectionKeys, isOpenConnectionQuery } from "@/shared/query/keys";
import { resetConnectionState } from "@/stores/connection-reset";
import { ConnectionProgress } from "../components/connection-progress";

const adopt = (state: ConnectionsStateSchemaType) => {
	setActiveConnection(state.active);

	if (state.active) posthogAnalytics.capture("db_connected");
};

/** How often the app asks again while the DB Studio server cannot be reached. */
export const SERVER_RECONNECT_INTERVAL_MS = 3_000;

/**
 * The saved connections and the one the server names for this tab. Refetched on focus to notice
 * that the server restarted and closed it, and every few seconds while the server cannot be reached.
 */
const useConnectionsQuery = () =>
	useQuery({
		queryKey: connectionKeys.state(),
		queryFn: async () => {
			const state = (await getConnections()).data.data;

			// The first answer names this tab's connection, or the latest for a new tab. Adopted
			// here, before the app renders and sends database requests; later changes go through
			// useConnectionChangeWatcher, which tells the user.
			if (getActiveConnection() === undefined) adopt(state);

			return state;
		},
		refetchOnWindowFocus: true,
		refetchInterval: (query) =>
			query.state.status === "error" ? SERVER_RECONNECT_INTERVAL_MS : false,
		staleTime: 0,
	});

/** The saved connections and the saved entry of this tab's connection, when it has one. */
export const useConnections = () => {
	const { data, isLoading, isFetching, error, errorUpdateCount, refetch } =
		useConnectionsQuery();

	const active = useActiveConnection();
	const connections = data?.connections ?? [];

	return {
		connections,
		activeEntry: connections.find((connection) => connection.id === active?.id),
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

/** Whether this tab has the bundled sample database open, under whatever name the user gave it. */
export const useIsSampleConnection = () => useConnections().activeEntry?.isSample ?? false;

/** Why this tab's connection offers no writes, if it is a read-only session. */
export const useReadOnlyReason = () =>
	useActiveConnection()?.readOnly ? "This connection is read-only" : undefined;

/** Why this tab's connection cannot create, change or drop tables and columns, if it cannot. */
export const useSchemaLockReason = () => {
	const readOnly = useReadOnlyReason();
	const engine = useDatabaseEngine();

	return (
		readOnly ??
		(engine?.schemaMutation === false
			? "Not available: this database's tables have a fixed schema"
			: undefined)
	);
};

/**
 * Drops everything cached for the previous database, including unsaved edits and open sheets, and
 * starts over at `/`. Query tabs stay.
 */
const useSwitchConnection = () => {
	const queryClient = useQueryClient();
	const navigate = useNavigate();

	return async (state: ConnectionsStateSchemaType) => {
		// A focus refetch still in flight would answer for the previous connection after this.
		await queryClient.cancelQueries({ queryKey: connectionKeys.state() });
		adopt(state);
		queryClient.removeQueries({ predicate: isOpenConnectionQuery });
		queryClient.setQueryData(connectionKeys.state(), state);
		resetConnectionState();
		void navigate({ to: "/", search: {} });
	};
};

export const useConnect = () => {
	const switchTo = useSwitchConnection();
	const queryClient = useQueryClient();
	const active = useActiveConnection();

	// The pasted URL's test in flight, so Cancel can stop waiting for it.
	const urlTest = useRef<AbortController | null>(null);

	const urlMutation = useMutation({
		mutationFn: async ({
			data,
			signal,
		}: {
			data: ConnectUrlSchemaType;
			signal: AbortSignal;
		}) => (await connectUrl(data, signal)).data.data,
		onSuccess: switchTo,
	});

	// Leaving the form (another connection opened) stops the wait, so a late answer cannot switch.
	useEffect(() => () => urlTest.current?.abort(), []);

	const savedMutation = useMutation({
		mutationFn: async ({ id }: ConnectionSummarySchemaType) =>
			(await connectSavedConnection(id)).data.data,
		onSuccess: switchTo,
	});

	const discoveredMutation = useMutation({
		mutationFn: async (id: string) => (await connectDiscoveredConnection(id)).data.data,
		onSuccess: switchTo,
	});

	const sampleMutation = useMutation({
		mutationFn: async () => (await connectSampleDatabase()).data.data,
		onSuccess: switchTo,
	});

	const resetSampleMutation = useMutation({
		mutationFn: async () => (await resetSampleDatabase()).data.data,
		onSuccess: switchTo,
		// The server closes the sample before reseeding, so a failed reset can leave this tab on a
		// closed connection; refetching lets the connection watcher notice.
		onError: () => void queryClient.invalidateQueries({ queryKey: connectionKeys.state() }),
	});

	const connectError = (error: ApiError) =>
		active
			? `${apiErrorMessage(error, "Failed to connect")}. Still on the previous connection.`
			: apiErrorMessage(error, "Failed to connect");

	/** A pasted URL: the test runs behind a loading toast; a failure also shows under the field. */
	const connectPastedUrl = (data: ConnectUrlSchemaType) => {
		const test = new AbortController();
		urlTest.current = test;

		return toast.promise(urlMutation.mutateAsync({ data, signal: test.signal }), {
			loading: createElement(ConnectionProgress, { label: "Connecting…" }),
			success: "Connected",
			error: (error: ApiError) =>
				test.signal.aborted ? "Connection cancelled" : connectError(error),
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
			loading: createElement(ConnectionProgress, {
				label: `Connecting to ${connection.name}…`,
			}),
			success: `Connected to ${connection.name}`,
			error: connectError,
		});

	/** One click on a URL found in a `.env` file or a database file in the project. */
	const connectDiscovered = ({
		id,
		label,
	}: Extract<DiscoveredConnectionSchemaType, { kind: "url" }>) =>
		toast.promise(discoveredMutation.mutateAsync(id), {
			loading: createElement(ConnectionProgress, { label: `Connecting to ${label}…` }),
			success: `Connected to ${label}`,
			error: connectError,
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
	const switchTo = useSwitchConnection();

	const retryMutation = useMutation({
		mutationFn: async () => (await retryStartupConnection()).data.data,
		onSuccess: switchTo,
		// The server keeps the new reason, which replaces the one shown.
		onError: () => void queryClient.invalidateQueries({ queryKey: connectionKeys.state() }),
	});

	const dismissMutation = useMutation({
		mutationFn: async () => (await dismissStartupFailure()).data.data,
		onSuccess: (state) => queryClient.setQueryData(connectionKeys.state(), state),
	});

	const retry = () =>
		toast.promise(retryMutation.mutateAsync(), {
			loading: createElement(ConnectionProgress, { label: "Connecting…" }),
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
	const { data, isLoading } = useConnectionsQuery();
	const switchTo = useSwitchConnection();
	const seen = useRef<string | null | undefined>(undefined);
	const connectionId = data?.active?.connectionId ?? null;

	useEffect(() => {
		// Nothing loaded yet is not a connection: the first answer must not read as a switch.
		if (isLoading || !data) return;
		const previous = seen.current;
		seen.current = connectionId;

		if (
			previous === undefined ||
			previous === connectionId ||
			connectionId === (getActiveConnection()?.connectionId ?? null)
		) {
			return;
		}

		const { active, connections } = data;
		const entry = connections.find((connection) => connection.id === active?.id);
		void switchTo(data);
		toast.info(
			entry
				? `Connection changed to ${entry.name}`
				: active
					? "The connection changed"
					: "The connection was closed",
		);
	}, [isLoading, connectionId, data, switchTo]);
};
