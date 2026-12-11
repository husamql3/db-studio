import { aiProviderOption } from "../stores/ai-settings.store";
import { useAiQuota } from "./use-ai-quota";

/** What the assistant's button says about it: a status color and the line explaining it. */
export const useAssistantStatus = () => {
	const {
		provider,
		hasPersonalKey,
		usesHostedQuota,
		rateLimit,
		remaining,
		isLoadingRateLimit,
		errorRateLimit,
	} = useAiQuota();

	if (hasPersonalKey) {
		return {
			color: "bg-emerald-500",
			label: `AI Assistant · personal ${aiProviderOption(provider)?.label} key`,
		};
	}

	if (isLoadingRateLimit || errorRateLimit) {
		return { color: "bg-zinc-500", label: "AI status unavailable" };
	}

	return {
		color:
			!usesHostedQuota || remaining === 0
				? "bg-red-500"
				: remaining <= 5
					? "bg-yellow-500"
					: "bg-emerald-500",
		label:
			remaining > 0
				? `${remaining}/${rateLimit?.limit ?? 0} messages remaining`
				: "AI Assistant",
	};
};
