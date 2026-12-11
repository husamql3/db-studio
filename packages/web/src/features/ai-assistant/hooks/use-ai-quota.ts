import { HOSTED_AI_PROVIDER, type RateLimitResponse } from "@db-studio/shared/types";
import { useByok } from "@tanstack/ai-react";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { getRateLimit } from "@/shared/api";
import { chatKeys } from "@/shared/query/keys";
import { useAiSettingsStore } from "../stores/ai-settings.store";
import { aiByok } from "../utils/byok";

const useByokReady = () => {
	const [isReady, setIsReady] = useState(false);

	useEffect(() => {
		let active = true;
		void aiByok.ready().then(() => {
			if (active) setIsReady(true);
		});

		return () => {
			active = false;
		};
	}, []);

	return isReady;
};

export const useAiQuota = () => {
	const { provider } = useAiSettingsStore();
	const byok = useByok(aiByok);
	const isByokReady = useByokReady();
	const keyStatus = byok.status[provider];
	const hasPersonalKey = keyStatus?.state === "set" || keyStatus?.state === "locked";
	const usesHostedQuota = provider === HOSTED_AI_PROVIDER && !hasPersonalKey;

	const query = useQuery<RateLimitResponse>({
		queryKey: chatKeys.rateLimit(),
		queryFn: async () => (await getRateLimit()).data.data,
		enabled: isByokReady && usesHostedQuota,
	});

	// The cached quota outlives a switch to another provider or a personal key; it only applies
	// while the hosted quota does.
	const rateLimit = usesHostedQuota ? query.data : undefined;
	const remaining = rateLimit?.remaining ?? 0;

	return {
		provider,
		isByokReady,
		hasPersonalKey,
		usesHostedQuota,
		rateLimit,
		remaining,
		isLoadingRateLimit: usesHostedQuota && query.isLoading,
		errorRateLimit: usesHostedQuota ? query.error : null,
		refetchRateLimit: query.refetch,
		canSend: hasPersonalKey || (usesHostedQuota && remaining > 0),
	};
};
