import type {
	ConnectionSummarySchemaType,
	ConnectionsStateSchemaType,
	UpdateConnectionSchemaType,
} from "@db-studio/shared/types";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
	deleteConnection,
	updateConnection,
	type ApiError,
	apiErrorMessage,
} from "@/shared/api";
import { connectionKeys } from "@/shared/query/keys";
import { useConnect, useConnections } from "./use-connections";

/** Rename, recolor, switch read-only or forget a saved connection. Forgetting the open one leaves it open. */
export const useManageConnection = (connection: ConnectionSummarySchemaType) => {
	const queryClient = useQueryClient();
	const { active } = useConnections();
	const { connectSaved } = useConnect();

	const showState = (state: ConnectionsStateSchemaType) =>
		queryClient.setQueryData(connectionKeys.state(), state);

	const updateMutation = useMutation<
		ConnectionsStateSchemaType,
		ApiError,
		UpdateConnectionSchemaType
	>({
		mutationFn: async (data) => (await updateConnection(connection.id, data)).data.data,
	});

	const deleteMutation = useMutation<ConnectionsStateSchemaType, ApiError>({
		mutationFn: async () => (await deleteConnection(connection.id)).data.data,
		onSuccess: showState,
	});

	const rename = (name: string) =>
		toast.promise(updateMutation.mutateAsync({ name }).then(showState), {
			loading: "Renaming connection…",
			success: "Connection renamed",
			error: (error: ApiError) => apiErrorMessage(error, "Failed to rename connection"),
		});

	/** The dot changes in place, so only a failure is worth a toast. */
	const setColor = (color: UpdateConnectionSchemaType["color"]) =>
		toast.promise(updateMutation.mutateAsync({ color }).then(showState), {
			error: (error: ApiError) => apiErrorMessage(error, "Failed to change the color"),
		});

	/**
	 * The server closes the connection open in the old mode, so this tab reconnects to it; the
	 * reconnect's state replaces the one without a connection.
	 */
	const setReadOnly = (readOnly: boolean) =>
		toast.promise(
			updateMutation.mutateAsync({ readOnly }).then((state) => {
				if (active?.id === connection.id) void connectSaved({ ...connection, readOnly });
				else showState(state);
			}),
			{
				error: (error: ApiError) => apiErrorMessage(error, "Failed to change read-only mode"),
			},
		);

	const remove = () =>
		toast.promise(deleteMutation.mutateAsync(), {
			loading: "Removing connection…",
			success: "Connection removed",
			error: (error: ApiError) => apiErrorMessage(error, "Failed to remove connection"),
		});

	return { rename, setColor, setReadOnly, remove };
};
