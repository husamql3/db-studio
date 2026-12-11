import { toast } from "sonner";

/**
 * The app's one clipboard write. Resolves whether it copied; a failure says so in a toast, and
 * `success`, when given, confirms in one.
 */
export const copyText = (text: string, success?: string) =>
	toast
		// Async, so a page without `navigator.clipboard` (an insecure context) rejects, not throws.
		.promise(async () => navigator.clipboard.writeText(text), {
			success,
			error: "Could not copy to the clipboard",
		})
		.unwrap()
		.then(
			() => true,
			() => false,
		);
