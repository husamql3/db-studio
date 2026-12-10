import type {
	ConnectionSummarySchemaType,
	ConnectionsStateSchemaType,
	ConnectUrlSchemaType,
} from "@db-studio/shared/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { toast } from "sonner";
import {
	connectSampleDatabase,
	connectSavedConnection,
	connectUrl,
	getConnectionId,
	getConnections,
	resetSampleDatabase,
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
		isLoading,
		// A refetch of a query that never loaded drops its error until it settles, so a failed load
		// stays unreachable through each reconnect attempt instead of flashing back to loading.
		isServerUnreachable: error !== null || (data === undefined && errorUpdateCount > 0),
		isReconnecting: isFetching,
		error,
		reconnect: refetch,
	};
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

	const urlMutation = useMutation<ConnectionsStateSchemaType, ApiError, ConnectUrlSchemaType>({
		mutationFn: async (data) => (await connectUrl(data)).data.data,
		onSuccess: resetTo,
	});

	const savedMutation = useMutation<
		ConnectionsStateSchemaType,
		ApiError,
		ConnectionSummarySchemaType
	>({
		mutationFn: async ({ id }) => (await connectSavedConnection(id)).data.data,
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
	const connectPastedUrl = (data: ConnectUrlSchemaType) =>
		toast.promise(urlMutation.mutateAsync(data), {
			loading: "Connecting…",
			success: "Connected",
			error: (error: ApiError) =>
				active
					? `${apiErrorMessage(error, "Failed to connect")}. Still on the previous connection.`
					: apiErrorMessage(error, "Failed to connect"),
		});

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
		isConnectingUrl: urlMutation.isPending,
		urlError: urlMutation.error
			? apiErrorMessage(urlMutation.error, "Failed to connect")
			: null,
		clearUrlError: urlMutation.reset,
		connectSaved,
		connectSample,
		isConnectingSample: sampleMutation.isPending,
		resetSample,
		isResettingSample: resetSampleMutation.isPending,
	};
};

/**
 * This tab's connection is gone: the server restarted, or closed it to switch read-only. Its
 * cached data belongs to that database, so it starts over on the one the server now offers (none
 * after a close: the Connect page) and says why.
 */
export const useConnectionChangeWatcher = () => {
	const { active, connections, isLoading } = useConnections();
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

		void resetTo({ connections, active });
		const name = connections.find((c) => c.id === active?.id)?.name;
		toast.info(
			name
				? `Connection changed to ${name}`
				: active
					? "The connection changed"
					: "The connection was closed",
		);
	}, [isLoading, connectionId, connections, active, resetTo]);
};
