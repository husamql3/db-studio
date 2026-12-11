import JsonView from "@uiw/react-json-view";
import { ChevronDown } from "lucide-react";
import type { CSSProperties } from "react";
import { CopyButton } from "@/components/copy-button";
import { TableFooter } from "@/features/tables/components/table-footer";
import { useTheme } from "@/hooks/use-theme";
import { JSON_VIEW_DARK, JSON_VIEW_LIGHT } from "@/lib/json-view-theme";
import { usePersonalPreferencesStore } from "@/stores/personal-preferences.store";
import { formatCellValue } from "@/utils/format-cell-value";
import type { TableRef } from "@/utils/table-id";

const INHERIT_TEXT: CSSProperties = { fontSize: "inherit", lineHeight: "inherit" };

const getIdColor = (id: unknown) => {
	if (id === null) return "var(--w-rjv-type-null-color)";

	if (typeof id === "string") return "var(--w-rjv-type-string-color)";

	if (typeof id === "number") return "var(--w-rjv-type-int-color)";

	if (typeof id === "boolean") return "var(--w-rjv-type-boolean-color)";

	return "var(--w-rjv-color)";
};

/**
 * Monaco-style fold chevron as a real button, so nested nodes toggle from the keyboard. The
 * click bubbles to the library's row handler, which owns the expansion state.
 */
const FoldButton = (
	<JsonView.Arrow
		render={({ style }, { keyName }) => (
			<button
				type="button"
				// The library rotates the arrow -90deg while a node is folded; it exposes no other state.
				aria-expanded={style?.transform !== "rotate(-90deg)"}
				aria-label={keyName === undefined ? "Toggle document" : `Toggle ${keyName}`}
				className="mr-0.5 inline-flex size-[1em] cursor-pointer items-center justify-center rounded-sm text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
			>
				<ChevronDown
					className="size-[0.9em]"
					style={{ transform: style?.transform }}
				/>
			</button>
		)}
	/>
);

const DocumentCard = ({
	doc,
	indentWidth,
}: {
	doc: Record<string, unknown>;
	indentWidth: number;
}) => {
	// JSON.stringify keeps null, "", 0 and false visible and quotes strings like the body does.
	const idLabel = "_id" in doc ? JSON.stringify(doc._id) : "missing";

	return (
		<li className="overflow-hidden rounded-md border border-border">
			<div className="group flex min-h-8 items-center gap-2 border-b border-border bg-muted/40 px-3 py-1">
				<span className="shrink-0 select-none font-sans text-xs text-muted-foreground">
					_id
				</span>
				<span
					className="min-w-0 truncate"
					style={{ color: "_id" in doc ? getIdColor(doc._id) : "var(--muted-foreground)" }}
					title={idLabel}
				>
					{idLabel}
				</span>
				<CopyButton
					// The copy button hides empty values; copy null and "" as the header shows them.
					value={doc._id === null || doc._id === "" ? idLabel : formatCellValue(doc._id)}
					className="static shrink-0 translate-y-0"
				/>
			</div>
			<div className="overflow-x-auto px-3 py-2">
				<JsonView
					value={doc}
					style={INHERIT_TEXT}
					objectSortKeys={false}
					displayObjectSize={true}
					displayDataTypes={false}
					indentWidth={indentWidth}
					collapsed={2}
					shortenTextAfterLength={120}
					highlightUpdates={false}
					enableClipboard={true}
				>
					{FoldButton}
				</JsonView>
			</div>
		</li>
	);
};

export const TableDocumentView = ({
	tableName,
	schemaName,
	rows,
}: TableRef & { rows: Record<string, unknown>[] }) => {
	const { isDark } = useTheme();
	const { editor } = usePersonalPreferencesStore();
	// Monaco indents by tab size in characters; its monospace fonts advance about 0.6em.
	const indentWidth = Math.round(editor.tabSize * editor.fontSize * 0.6);

	return (
		<div className="flex-1 w-full flex flex-col overflow-hidden pb-9">
			<div className="flex-1 overflow-auto bg-background p-3">
				<ul
					aria-label={`${tableName} documents`}
					className="flex flex-col gap-2"
					style={{
						...(isDark ? JSON_VIEW_DARK : JSON_VIEW_LIGHT),
						fontFamily: "var(--w-rjv-font-family)",
						fontSize: editor.fontSize,
						lineHeight: 1.5,
					}}
				>
					{rows.map((doc, index) => (
						<DocumentCard
							// The adapter sends ObjectIds as hex strings, so an ObjectId and a string _id
							// can match; the position keeps keys unique within the page.
							key={`${index}:${JSON.stringify(doc._id)}`}
							doc={doc}
							indentWidth={indentWidth}
						/>
					))}
				</ul>
			</div>
			<TableFooter
				tableName={tableName}
				schemaName={schemaName}
				variant="document"
			/>
		</div>
	);
};
