import { z } from "zod";

export type BaseResponse<T> = {
	data: T;
	message?: string;
};

/** The body of every failed response, from the server and from the AI proxy. */
export const apiErrorSchema = z.object({
	error: z.string().min(1),
	details: z.string().optional(),
	/** Correlates this failure with the server log line and error report. */
	requestId: z.string().optional(),
});

export type ApiError = z.infer<typeof apiErrorSchema>;
