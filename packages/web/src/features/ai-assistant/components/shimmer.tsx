import { cn } from "@db-studio/ui/utils";
import type { CSSProperties } from "react";

type ShimmerProps = {
	children: string;
	className?: string;
};

export const Shimmer = ({ children, className }: ShimmerProps) => (
	<p
		className={cn(
			"relative inline-block bg-size-[250%_100%,auto] bg-clip-text text-transparent",
			"[--bg:linear-gradient(90deg,#0000_calc(50%-var(--spread)),var(--color-background),#0000_calc(50%+var(--spread)))] [background-repeat:no-repeat,padding-box]",
			"animate-shimmer",
			className,
		)}
		// SAFETY: CSS custom properties are valid inline styles; React's CSSProperties just doesn't list them.
		style={
			{
				"--spread": `${children.length * 2}px`,
				backgroundImage:
					"var(--bg), linear-gradient(var(--color-muted-foreground), var(--color-muted-foreground))",
			} as CSSProperties
		}
	>
		{children}
	</p>
);
