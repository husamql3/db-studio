export type RateLimitResponse = {
	limit: number;
	used: number;
	remaining: number;
	/** The proxy could not be reached, so the quota is unknown, not used up. */
	unavailable?: boolean;
};
