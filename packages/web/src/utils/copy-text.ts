import { toast } from "sonner";

export const copyText = (text: string, success: string) =>
	toast.promise(navigator.clipboard.writeText(text), {
		success,
		error: "Could not copy to the clipboard",
	});
