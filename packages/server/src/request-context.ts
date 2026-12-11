import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import { REQUEST_ID_PATTERN } from "@db-studio/shared/constants";
import type { DatabaseTypeSchema } from "@db-studio/shared/types";

type RequestContext = {
	requestId: string;
	operation: string;
	dbType?: DatabaseTypeSchema;
	/** `X-Connection-Id`, or the latest connection when the request arrived without one. */
	connectionId?: string;
};

const requestContext = new AsyncLocalStorage<RequestContext>();

/** A caller-supplied ID is kept only when it is a plain token, so it stays safe to log. */
export const resolveRequestId = (incoming: string | undefined): string =>
	incoming && REQUEST_ID_PATTERN.test(incoming) ? incoming : randomUUID();

export const runWithRequestContext = <T>(context: RequestContext, callback: () => T): T =>
	requestContext.run(context, callback);

export const currentRequestContext = (): RequestContext | undefined =>
	requestContext.getStore();

export const currentRequestId = (): string | undefined => requestContext.getStore()?.requestId;

export const currentConnectionId = (): string | undefined =>
	requestContext.getStore()?.connectionId;
