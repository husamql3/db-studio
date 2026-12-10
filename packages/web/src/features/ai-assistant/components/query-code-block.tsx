import type { DatabaseEngine } from "@db-studio/shared/types";
import { Button } from "@db-studio/ui/button";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { Check, Copy, Play, SquareTerminal } from "lucide-react";
import { useEffect, useState } from "react";
import { CodeBlock, type CustomRenderer, type CustomRendererProps } from "streamdown";
import { sendToRunner } from "@/features/query-runner";
import { useDatabaseEngine } from "@/hooks/use-database-engine";

/** The code fence languages the runner of each editor language accepts. */
const RUNNABLE_LANGUAGES: Record<DatabaseEngine["editorLanguage"], string[]> = {
	pgsql: [
		"sql",
		"pgsql",
		"postgres",
		"postgresql",
		"mysql",
		"tsql",
		"sqlite",
		"plsql",
		"clickhouse",
	],
	json: ["json"],
	plaintext: ["redis"],
};

const QueryCodeBlock = ({ code, language, isIncomplete }: CustomRendererProps) => {
	const navigate = useNavigate();

	const onRunner = useRouterState({
		select: (state) => state.location.pathname.startsWith("/runner"),
	});

	const engine = useDatabaseEngine();
	const runnable = !!engine && RUNNABLE_LANGUAGES[engine.editorLanguage].includes(language);
	const [copied, setCopied] = useState(false);
	const query = code.trimEnd();

	useEffect(() => {
		if (!copied) return;
		const timer = setTimeout(() => setCopied(false), 2000);

		return () => clearTimeout(timer);
	}, [copied]);

	const send = (run: boolean) => {
		sendToRunner(query, { run });

		if (!onRunner) void navigate({ to: "/runner" });
	};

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
				onClick={() => {
					void navigator.clipboard.writeText(query).then(() => setCopied(true));
				}}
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
						onClick={() => send(false)}
					>
						<SquareTerminal />
						{onRunner ? "Insert into Runner" : "Open in Runner"}
					</Button>
					<Button
						type="button"
						variant="ghost"
						size="sm"
						disabled={isIncomplete}
						onClick={() => send(true)}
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
	{ language: Object.values(RUNNABLE_LANGUAGES).flat(), component: QueryCodeBlock },
];
