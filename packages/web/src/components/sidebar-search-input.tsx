import { Input } from "@db-studio/ui/input";
import { Kbd } from "@db-studio/ui/kbd";
import { Search } from "lucide-react";
import { type ComponentProps, useRef } from "react";
import { useFocusOnSlash } from "@/hooks/use-focus-on-slash";

/** The search box at the top of a sidebar list; `/` focuses it. */
export const SidebarSearchInput = (
	props: Omit<ComponentProps<"input">, "ref" | "className">,
) => {
	const inputRef = useRef<HTMLInputElement>(null);

	useFocusOnSlash(inputRef);

	return (
		<div className="relative min-w-0 flex-1">
			<Search className="pointer-events-none absolute left-2 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
			<Input
				ref={inputRef}
				variant="outline"
				className="h-8 rounded-sm pl-8 pr-8"
				{...props}
			/>
			<Kbd className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-xs">
				/
			</Kbd>
		</div>
	);
};
