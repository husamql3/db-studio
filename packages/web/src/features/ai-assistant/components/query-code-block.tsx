import { EDITOR_LANGUAGES } from "@db-studio/shared/types";
import { Button } from "@db-studio/ui/button";
import { Check, Copy, Play, SquareTerminal } from "lucide-react";
import { CodeBlock, type CustomRenderer, type CustomRendererProps } from "streamdown";
import { useCopy } from "@/components/copy-button";
import { useDatabaseEngine } from "@/hooks/use-database-engine";
import { useSection } from "@/lib/sections";
import { openInRunner } from "@/stores/runner-request.store";

const QueryCodeBlock = ({ code, language, isIncomplete }: CustomRendererProps) => {
	const onRunner = useSection()?.id === "runner";
	const engine = useDatabaseEngine();

	const runnable =
		!!engine && EDITOR_LANGUAGES[engine.editorLanguage].fences.includes(language);

	const { copied, copy } = useCopy();
	const query = code.trimEnd();

	return (
		<CodeBlock
			code={code}
			language={language}
			isIncomplete={isIncomplete}
		>
			<Button
				type="button"
				variant="ghost"
				size="sm"
				onClick={() => void copy(query)}
			>
				{copied ? <Check /> : <Copy />}
				{copied ? "Copied" : "Copy"}
			</Button>
			{runnable && (
				<>
					<Button
						type="button"
						variant="ghost"
						size="sm"
						disabled={isIncomplete}
						onClick={() => openInRunner(query)}
					>
						<SquareTerminal />
						{onRunner ? "Insert into Runner" : "Open in Runner"}
					</Button>
					<Button
						type="button"
						variant="ghost"
						size="sm"
						disabled={isIncomplete}
						onClick={() => openInRunner(query, { run: true })}
					>
						<Play />
						Run
					</Button>
				</>
			)}
		</CodeBlock>
	);
};

export const queryCodeRenderers: CustomRenderer[] = [
	{
		language: Object.values(EDITOR_LANGUAGES).flatMap(({ fences }) => fences),
		component: QueryCodeBlock,
	},
];
