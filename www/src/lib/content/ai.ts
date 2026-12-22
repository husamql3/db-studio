import { AI_PROVIDER_OPTIONS, HOSTED_AI_PROVIDER } from "@db-studio/shared/types";

/** The providers a personal key can be for, as prose. */
export const AI_PROVIDER_LIST = new Intl.ListFormat("en", { type: "disjunction" }).format(
	AI_PROVIDER_OPTIONS.map(({ label }) => label),
);

export const HOSTED_AI_PROVIDER_NAME = AI_PROVIDER_OPTIONS.find(
	({ id }) => id === HOSTED_AI_PROVIDER,
)?.label;
