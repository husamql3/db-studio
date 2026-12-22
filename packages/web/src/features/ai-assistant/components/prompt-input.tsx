import {
	InputGroup,
	InputGroupAddon,
	InputGroupButton,
	InputGroupTextarea,
} from "@db-studio/ui/input-group";
import { cn } from "@db-studio/ui/utils";
import { CornerDownLeftIcon, SquareIcon } from "lucide-react";
import {
	type ComponentProps,
	type HTMLAttributes,
	type KeyboardEventHandler,
	useState,
} from "react";

type PromptInputProps = Omit<HTMLAttributes<HTMLFormElement>, "onSubmit"> & {
	onSubmit: () => void;
};

export const PromptInput = ({ className, onSubmit, children, ...props }: PromptInputProps) => (
	<form
		className={cn("w-full", className)}
		onSubmit={(event) => {
			event.preventDefault();
			onSubmit();
		}}
		{...props}
	>
		<InputGroup className="overflow-hidden">{children}</InputGroup>
	</form>
);

type PromptInputBodyProps = HTMLAttributes<HTMLDivElement>;

export const PromptInputBody = ({ className, ...props }: PromptInputBodyProps) => (
	<div
		className={cn("contents", className)}
		{...props}
	/>
);

type PromptInputTextareaProps = ComponentProps<typeof InputGroupTextarea>;

export const PromptInputTextarea = ({ className, ...props }: PromptInputTextareaProps) => {
	const [isComposing, setIsComposing] = useState(false);

	const handleKeyDown: KeyboardEventHandler<HTMLTextAreaElement> = (e) => {
		if (e.key !== "Enter" || e.shiftKey || isComposing || e.nativeEvent.isComposing) return;

		e.preventDefault();
		e.currentTarget.form?.requestSubmit();
	};

	return (
		<InputGroupTextarea
			className={cn("field-sizing-content max-h-48 min-h-16", className)}
			onCompositionEnd={() => setIsComposing(false)}
			onCompositionStart={() => setIsComposing(true)}
			onKeyDown={handleKeyDown}
			{...props}
		/>
	);
};

type PromptInputFooterProps = Omit<ComponentProps<typeof InputGroupAddon>, "align">;

export const PromptInputFooter = ({ className, ...props }: PromptInputFooterProps) => (
	<InputGroupAddon
		align="block-end"
		className={cn("justify-end gap-1", className)}
		{...props}
	/>
);

type PromptInputSubmitProps = Omit<
	ComponentProps<typeof InputGroupButton>,
	"type" | "onClick"
> & {
	isStreaming: boolean;
	onStop: () => void;
};

export const PromptInputSubmit = ({
	isStreaming,
	onStop,
	...props
}: PromptInputSubmitProps) => (
	<InputGroupButton
		aria-label={isStreaming ? "Stop" : "Submit"}
		size="icon-sm"
		variant="default"
		{...props}
		type={isStreaming ? "button" : "submit"}
		onClick={isStreaming ? onStop : undefined}
	>
		{isStreaming ? (
			<SquareIcon className="size-4" />
		) : (
			<CornerDownLeftIcon className="size-4" />
		)}
	</InputGroupButton>
);
