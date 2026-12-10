import { z } from "zod";

/** How many hosted-key AI messages the caller has left today, from the proxy's /chat/limit. */
export const rateLimitResponseSchema = z.object({
	limit: z.number().int().nonnegative(),
	used: z.number().int().nonnegative(),
	remaining: z.number().int().nonnegative(),
});

export type RateLimitResponse = z.infer<typeof rateLimitResponseSchema>;
