import type {
	BaseResponse,
	ConnectionSummarySchemaType,
	ConnectionsStateSchemaType,
	ConnectUrlSchemaType,
	DiscoveredConnectionSchemaType,
	UpdateConnectionSchemaType,
} from "@db-studio/shared/types";
import { rootApi } from "./client";

export const getConnections = () =>
	rootApi.get<BaseResponse<ConnectionsStateSchemaType>>("/connections");

export const connectUrl = (data: ConnectUrlSchemaType, signal?: AbortSignal) =>
	rootApi.post<BaseResponse<ConnectionsStateSchemaType>>("/connections", data, { signal });

export const connectSampleDatabase = () =>
	rootApi.post<BaseResponse<ConnectionsStateSchemaType>>("/connections/sample");

export const resetSampleDatabase = () =>
	rootApi.post<BaseResponse<ConnectionsStateSchemaType>>("/connections/sample/reset");

export const getDiscoveredConnections = () =>
	rootApi.get<BaseResponse<DiscoveredConnectionSchemaType[]>>("/connections/discover");

export const connectDiscoveredConnection = (id: string) =>
	rootApi.post<BaseResponse<ConnectionsStateSchemaType>>(
		`/connections/discover/${encodeURIComponent(id)}/connect`,
	);

export const connectSavedConnection = (id: string) =>
	rootApi.post<BaseResponse<ConnectionsStateSchemaType>>(
		`/connections/${encodeURIComponent(id)}/connect`,
	);

export const updateConnection = (id: string, data: UpdateConnectionSchemaType) =>
	rootApi.patch<BaseResponse<ConnectionSummarySchemaType>>(
		`/connections/${encodeURIComponent(id)}`,
		data,
	);

export const deleteConnection = (id: string) =>
	rootApi.delete<BaseResponse<string>>(`/connections/${encodeURIComponent(id)}`);

/** Tries the database URL from `.env` or the shell that did not open at startup again. */
export const retryStartupConnection = () =>
	rootApi.post<BaseResponse<ConnectionsStateSchemaType>>("/connections/startup/retry");

export const dismissStartupFailure = () =>
	rootApi.delete<BaseResponse<ConnectionsStateSchemaType>>("/connections/startup");
