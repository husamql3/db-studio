import { HOSTED_AI_PROVIDER } from "@db-studio/shared/types";
import { defineByok, memoryStorage } from "@tanstack/ai-client/byok";

export const aiByok = defineByok({
	storage: memoryStorage(),
});

aiByok.setServerCoverage({ [HOSTED_AI_PROVIDER]: true });
