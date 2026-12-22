import {
	Collapsible,
	CollapsibleContent,
	CollapsibleTrigger,
} from "@db-studio/ui/collapsible";
import { cn } from "@db-studio/ui/utils";
import { BrainIcon, ChevronDownIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Streamdown } from "streamdown";
import { Shimmer } from "./shimmer";

const AUTO_CLOSE_DELAY = 1000;
const MS_IN_S = 1000;

type ReasoningProps = {
	isStreaming: boolean;
	children: string;
};

export const Reasoning = ({ isStreaming, children }: ReasoningProps) => {
	const [isOpen, setIsOpen] = useState(true);
	const [duration, setDuration] = useState<number>();
	const startedAt = useRef<number>(undefined);

	useEffect(() => {
		if (isStreaming) {
			startedAt.current ??= Date.now();

			return;
		}

		if (startedAt.current !== undefined) {
			setDuration(Math.ceil((Date.now() - startedAt.current) / MS_IN_S));
		}

		const timer = setTimeout(() => setIsOpen(false), AUTO_CLOSE_DELAY);

		return () => clearTimeout(timer);
	}, [isStreaming]);

	return (
		<Collapsible
			className="not-prose mb-4"
			open={isOpen}
			onOpenChange={setIsOpen}
		>
			<CollapsibleTrigger className="flex w-full items-center gap-2 text-muted-foreground text-sm transition-colors hover:text-foreground">
				<BrainIcon className="size-4" />
				{isStreaming ? (
					<Shimmer>Thinking...</Shimmer>
				) : (
					<p>
						{duration === undefined
							? "Thought for a few seconds"
							: `Thought for ${duration} seconds`}
					</p>
				)}
				<ChevronDownIcon
					className={cn("size-4 transition-transform", isOpen ? "rotate-180" : "rotate-0")}
				/>
			</CollapsibleTrigger>
			<CollapsibleContent className="data-[state=closed]:fade-out-0 data-[state=closed]:slide-out-to-top-2 data-[state=open]:slide-in-from-top-2 mt-4 text-sm text-muted-foreground outline-none data-[state=closed]:animate-out data-[state=open]:animate-in">
				<Streamdown>{children}</Streamdown>
			</CollapsibleContent>
		</Collapsible>
	);
};
