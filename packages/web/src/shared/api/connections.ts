import type {
	BaseResponse,
	ConnectionsStateSchemaType,
	ConnectUrlSchemaType,
	UpdateConnectionSchemaType,
} from "@db-studio/shared/types";
import { rootApi } from "./client";

export const getConnections = () =>
	rootApi.get<BaseResponse<ConnectionsStateSchemaType>>("/connections");

export const connectUrl = (data: ConnectUrlSchemaType) =>
	rootApi.post<BaseResponse<ConnectionsStateSchemaType>>("/connections", data);

export const connectSampleDatabase = () =>
	rootApi.post<BaseResponse<ConnectionsStateSchemaType>>("/connections/sample");

export const connectSavedConnection = (id: string) =>
	rootApi.post<BaseResponse<ConnectionsStateSchemaType>>(
		`/connections/${encodeURIComponent(id)}/connect`,
	);

export const updateConnection = (id: string, data: UpdateConnectionSchemaType) =>
	rootApi.patch<BaseResponse<ConnectionsStateSchemaType>>(
		`/connections/${encodeURIComponent(id)}`,
		data,
	);

export const deleteConnection = (id: string) =>
	rootApi.delete<BaseResponse<ConnectionsStateSchemaType>>(
		`/connections/${encodeURIComponent(id)}`,
	);
