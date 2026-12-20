import { cn } from "@db-studio/ui/utils";
import * as monaco from "monaco-editor";
import { type KeyboardEvent, useEffect, useRef } from "react";
import { useMonacoEditor } from "@/hooks/use-monaco-editor";

type JsonEditorProps = {
	value: string;
	onChange: (value: string) => void;
	onSave: () => void;
	className?: string;
};

/**
 * Monaco-backed JSON editor with line numbers, used by the JSON cell popover.
 * Mounts once and syncs its value through an effect so typing never recreates the editor.
 */
export const JsonEditor = ({ value, onChange, onSave, className }: JsonEditorProps) => {
	const hostRef = useRef<HTMLDivElement>(null);
	const { editorRef, create } = useMonacoEditor();
	const handlersRef = useRef({ onChange, onSave });
	handlersRef.current = { onChange, onSave };

	useEffect(() => {
		if (!hostRef.current) return;

		const instance = create(hostRef.current, {
			value,
			language: "json",
			lineNumbers: "on",
			lineNumbersMinChars: 3,
			lineDecorationsWidth: 4,
			overviewRulerLanes: 0,
			hideCursorInOverviewRuler: true,
			scrollBeyondLastLine: false,
			renderLineHighlight: "none",
			padding: { top: 6, bottom: 6 },
			scrollbar: { horizontal: "hidden", vertical: "auto", useShadows: false },
		});

		const model = instance.getModel();

		if (model) {
			instance.setPosition(model.getFullModelRange().getEndPosition());
		}

		instance.focus();

		const disposables = [
			instance.onDidChangeModelContent(() =>
				handlersRef.current.onChange(instance.getValue()),
			),
			instance.addAction({
				id: "db-studio.save-json-cell",
				label: "Save changes",
				keybindings: [monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter],
				run: () => handlersRef.current.onSave(),
			}),
		];

		return () => {
			for (const disposable of disposables) disposable.dispose();
			instance.dispose();
		};
	}, []);

	useEffect(() => {
		const instance = editorRef.current;

		if (instance && instance.getValue() !== value) {
			instance.setValue(value);
		}
	}, [value]);

	// The grid listens for arrow/enter keys on its cells; keep them inside the editor.
	const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => event.stopPropagation();

	return (
		<div
			ref={hostRef}
			onKeyDown={onKeyDown}
			className={cn("w-full", className)}
		/>
	);
};
