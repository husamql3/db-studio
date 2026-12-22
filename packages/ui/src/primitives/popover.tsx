import * as PopoverPrimitive from "@radix-ui/react-popover";
import type * as React from "react";
import { useContext } from "react";
import { DialogContext } from "../dialog-context";
import { cn } from "../utils";

function Popover({ modal, ...props }: React.ComponentProps<typeof PopoverPrimitive.Root>) {
	// A modal dialog's scroll lock swallows wheel events outside it, and the popover renders in a
	// portal outside it. Only a modal popover, with its own lock, scrolls there.
	const inDialog = useContext(DialogContext);

	return (
		<PopoverPrimitive.Root
			data-slot="popover"
			modal={modal ?? inDialog}
			{...props}
		/>
	);
}

function PopoverTrigger({ ...props }: React.ComponentProps<typeof PopoverPrimitive.Trigger>) {
	return (
		<PopoverPrimitive.Trigger
			data-slot="popover-trigger"
			{...props}
		/>
	);
}

function PopoverContent({
	className,
	align = "center",
	sideOffset = 4,
	...props
}: React.ComponentProps<typeof PopoverPrimitive.Content>) {
	return (
		<PopoverPrimitive.Portal>
			<PopoverPrimitive.Content
				data-slot="popover-content"
				align={align}
				sideOffset={sideOffset}
				className={cn(
					"bg-popover text-popover-foreground data-open:animate-in data-closed:animate-out data-closed:fade-out-0 data-open:fade-in-0 data-closed:zoom-out-95 data-open:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 ring-foreground/10 flex flex-col gap-4 rounded-lg p-2.5 text-xs shadow-md ring-1 duration-150 data-closed:duration-100 ease-out z-50 w-72 origin-(--radix-popover-content-transform-origin) outline-hidden",
					className,
				)}
				{...props}
			/>
		</PopoverPrimitive.Portal>
	);
}

function PopoverAnchor({ ...props }: React.ComponentProps<typeof PopoverPrimitive.Anchor>) {
	return (
		<PopoverPrimitive.Anchor
			data-slot="popover-anchor"
			{...props}
		/>
	);
}

export { Popover, PopoverAnchor, PopoverContent, PopoverTrigger };
