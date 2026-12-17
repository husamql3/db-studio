import type {
	ConnectionSummarySchemaType,
	ConnectionsStateSchemaType,
	ConnectUrlSchemaType,
} from "@db-studio/shared/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { createElement, useEffect, useRef } from "react";
import { toast } from "sonner";
import { useActiveConnection, useDatabaseEngine } from "@/hooks/use-database-engine";
import { posthogAnalytics } from "@/lib/posthog";
import {
	connectSampleDatabase,
	connectSavedConnection,
	connectUrl,
	getActiveConnection,
	getConnections,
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

/**
 * The saved connections and the one the server names for this tab. Refetched on focus to notice
 * that the server restarted and closed it.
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
		staleTime: 0,
	});

/** The saved connections and the saved entry of this tab's connection, when it has one. */
export const useConnections = () => {
	const { data, isLoading, error } = useConnectionsQuery();
	const active = useActiveConnection();
	const connections = data?.connections ?? [];

	return {
		connections,
		activeEntry: connections.find((connection) => connection.id === active?.id),
		isLoading,
		error,
	};
};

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
	const active = useActiveConnection();

	const urlMutation = useMutation({
		mutationFn: async (data: ConnectUrlSchemaType) => (await connectUrl(data)).data.data,
		onSuccess: switchTo,
	});

	const savedMutation = useMutation({
		mutationFn: async ({ id }: ConnectionSummarySchemaType) =>
			(await connectSavedConnection(id)).data.data,
		onSuccess: switchTo,
	});

	const sampleMutation = useMutation({
		mutationFn: async () => (await connectSampleDatabase()).data.data,
		onSuccess: switchTo,
	});

	const connectError = (error: ApiError) =>
		active
			? `${apiErrorMessage(error, "Failed to connect")}. Still on the previous connection.`
			: apiErrorMessage(error, "Failed to connect");

	/** A pasted URL: the test runs behind a loading toast; a failure also shows under the field. */
	const connectPastedUrl = (data: ConnectUrlSchemaType) =>
		toast.promise(urlMutation.mutateAsync(data), {
			loading: createElement(ConnectionProgress, { label: "Connecting…" }),
			success: "Connected",
			error: connectError,
		});

	/** One click on a saved connection: the test runs behind a loading toast. */
	const connectSaved = (connection: ConnectionSummarySchemaType) =>
		toast.promise(savedMutation.mutateAsync(connection), {
			loading: createElement(ConnectionProgress, {
				label: `Connecting to ${connection.name}…`,
			}),
			success: `Connected to ${connection.name}`,
			error: connectError,
		});

	/** The bundled SQLite shop, seeded on first use, so there is something to explore. */
	const connectSample = () =>
		toast.promise(sampleMutation.mutateAsync(), {
			loading: "Opening the sample database…",
			success: "Connected to the sample database",
			error: (error: ApiError) => apiErrorMessage(error, "Failed to open the sample database"),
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
	};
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
