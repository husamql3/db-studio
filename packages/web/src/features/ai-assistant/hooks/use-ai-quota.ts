import type { RateLimitResponse } from "@db-studio/shared/types";
import { useByok } from "@tanstack/ai-react";
import { useQuery } from "@tanstack/react-query";
import {
	aiByok,
	HOSTED_AI_PROVIDER,
	useAiByokReady,
	useAiSettingsStore,
} from "@/features/settings";
import { getRateLimit } from "@/shared/api";
import { chatKeys } from "@/shared/query/keys";

/** Whether the assistant can send: with a personal key, or on the hosted provider's quota. */
export const useAiQuota = () => {
	const { provider } = useAiSettingsStore();
	const byok = useByok(aiByok);
	const isByokReady = useAiByokReady();
	const keyStatus = byok.status[provider];
	const hasPersonalKey = keyStatus?.state === "set" || keyStatus?.state === "locked";
	const usesHostedQuota = provider === HOSTED_AI_PROVIDER && !hasPersonalKey;

	const {
		data: rateLimit,
		isLoading: isLoadingRateLimit,
		error: errorRateLimit,
		refetch: refetchRateLimit,
	} = useQuery<RateLimitResponse>({
		queryKey: chatKeys.rateLimit(),
		queryFn: async () => (await getRateLimit()).data,
		enabled: isByokReady && usesHostedQuota,
	});

	const remaining = rateLimit?.remaining ?? 0;
	// The proxy could not be reached, so the quota is unknown, not used up.
	const quotaUnavailable = usesHostedQuota && (!!errorRateLimit || !!rateLimit?.unavailable);
	// Only a quota the proxy reported, never one still loading or unknown.
	const quotaExhausted = usesHostedQuota && !quotaUnavailable && rateLimit?.remaining === 0;

	return {
		provider,
		isByokReady,
		hasPersonalKey,
		usesHostedQuota,
		rateLimit,
		remaining,
		isLoadingRateLimit,
		quotaUnavailable,
		quotaExhausted,
		refetchRateLimit,
		// A quota still loading does not block: the proxy refuses the message if it is used up.
		canSend:
			isByokReady &&
			(hasPersonalKey || (usesHostedQuota && !quotaUnavailable && !quotaExhausted)),
	};
};
