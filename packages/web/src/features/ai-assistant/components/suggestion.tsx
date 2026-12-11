import { Button } from "@db-studio/ui/button";
import { ScrollArea, ScrollBar } from "@db-studio/ui/scroll-area";
import { cn } from "@db-studio/ui/utils";
import type { ComponentProps } from "react";

type SuggestionsProps = ComponentProps<typeof ScrollArea>;

export const Suggestions = ({ className, children, ...props }: SuggestionsProps) => (
	// The scrollbar stays visible so chips past the edge are discoverable, not silently clipped.
	<ScrollArea
		type="always"
		className="w-full min-w-0 whitespace-nowrap"
		{...props}
	>
		<div className={cn("flex w-max flex-nowrap items-center gap-2 pb-3", className)}>
			{children}
		</div>
		<ScrollBar orientation="horizontal" />
	</ScrollArea>
);

export const Suggestion = ({ className, ...props }: ComponentProps<typeof Button>) => (
	<Button
		className={cn("cursor-pointer rounded-full px-4", className)}
		size="lg"
		type="button"
		variant="outline"
		{...props}
	/>
);
