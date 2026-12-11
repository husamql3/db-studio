import { toast } from "sonner";

/** Copies `text` and toasts `success`, or that the clipboard refused it. */
export const copyText = (text: string, success: string) =>
	toast.promise(navigator.clipboard.writeText(text), {
		success,
		error: "Could not copy to the clipboard",
	});
