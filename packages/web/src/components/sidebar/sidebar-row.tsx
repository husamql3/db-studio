import { cn } from "@db-studio/ui/utils";
import { Slot } from "@radix-ui/react-slot";
import type { ComponentProps } from "react";

/** Styles its one child (a link or button) as a sidebar list row; the active row gets a bar on its left edge. */
export const SidebarRow = ({
	isActive = false,
	className,
	...props
}: ComponentProps<typeof Slot> & { isActive?: boolean }) => (
	<Slot
		className={cn(
			"relative flex w-full items-center gap-2 py-1.5 pl-4 pr-2 text-left text-sm transition-colors focus:outline-none",
			isActive
				? "bg-sidebar-accent font-medium text-sidebar-accent-foreground before:absolute before:inset-y-0 before:left-0 before:w-1 before:bg-primary"
				: "text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground focus:bg-sidebar-accent focus:text-sidebar-accent-foreground",
			className,
		)}
		{...props}
	/>
);
