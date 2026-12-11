import type { BaseResponse, RateLimitResponse } from "@db-studio/shared/types";
import { apiBaseUrl, rootApi } from "./client";

export const getRateLimit = () => rootApi.get<BaseResponse<RateLimitResponse>>("/chat/limit");

/** The chat streams server-sent events outside Axios; send `requestHeaders()` with it. */
export const chatUrl = `${apiBaseUrl}/chat`;
