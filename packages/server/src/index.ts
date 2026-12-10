import { outro } from "@clack/prompts";
import color from "picocolors";
import { main } from "@/cmd/main.js";
import { sanitizeErrorMessage } from "@/sanitize-error.js";

main().catch((error: unknown) => {
	const message = error instanceof Error ? error.message : String(error);
	outro(color.red(`Startup failed: ${sanitizeErrorMessage(message)}`));
	process.exit(1);
});
