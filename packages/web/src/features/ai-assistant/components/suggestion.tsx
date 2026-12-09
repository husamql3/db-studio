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

type SuggestionProps = Omit<ComponentProps<typeof Button>, "onClick"> & {
	suggestion: string;
	onClick?: (suggestion: string) => void;
};

export const Suggestion = ({
	suggestion,
	onClick,
	className,
	variant = "outline",
	size = "sm",
	children,
	...props
}: SuggestionProps) => {
	const handleClick = () => {
		onClick?.(suggestion);
	};

	return (
		<Button
			className={cn("cursor-pointer rounded-full px-4", className)}
			onClick={handleClick}
			size={size}
			type="button"
			variant={variant}
			{...props}
		>
			{children || suggestion}
		</Button>
	);
};
