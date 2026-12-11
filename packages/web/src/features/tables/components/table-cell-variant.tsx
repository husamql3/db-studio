import type { ColumnInfoSchemaType } from "@db-studio/shared/types";
import { Badge } from "@db-studio/ui/badge";
import { Button } from "@db-studio/ui/button";
import { DatePicker, formatPickerValue } from "@db-studio/ui/date-picker";
import { Drawer, DrawerContent } from "@db-studio/ui/drawer";
import { Input } from "@db-studio/ui/input";
import { Kbd } from "@db-studio/ui/kbd";
import { Popover, PopoverAnchor, PopoverContent } from "@db-studio/ui/popover";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@db-studio/ui/select";
import { Textarea } from "@db-studio/ui/textarea";
import { cn } from "@db-studio/ui/utils";
import type { Cell, Table } from "@tanstack/react-table";
import {
	type ComponentProps,
	type KeyboardEvent,
	lazy,
	memo,
	type ReactElement,
	type ReactNode,
	Suspense,
	useRef,
	useState,
} from "react";
import { useHotkeys } from "react-hotkeys-hook";
import type { TableRecord } from "@/features/tables/table.type";
import { isMac } from "@/lib/platform";
import { usePersonalPreferencesStore } from "@/stores/personal-preferences.store";
import { CELL_DEFAULT, cellMarker, cellText } from "@/utils/cell-codec";
import { hasTimeOfDay, parseDateValue, toDateValue } from "@/utils/date-values";
import { useCellDraft } from "../hooks/use-cell-draft";
import { FkDrawerContent } from "./fk-drawer-content";
import { TableCellWrapper } from "./table-cell-wrapper";

/** A cell's text; NULL, empty text and a pending DEFAULT get labels no real value can mimic. */
export const CellContent = ({
	value,
	className,
	children,
}: {
	value: unknown;
	className?: string;
	children?: ReactNode;
}) => {
	const marker = cellMarker(value);

	return (
		<span
			data-slot="grid-cell-content"
			data-marker={marker ?? undefined}
			className={cn(className, marker && "font-mono text-xs text-muted-foreground/70")}
		>
			{marker ?? children ?? cellText(value)}
		</span>
	);
};

// Monaco is several megabytes; load it when a JSON cell is first edited, not with the grid.
const JsonEditor = lazy(() =>
	import("./json-editor").then((module) => ({ default: module.JsonEditor })),
);

type PopoverContentProps = ComponentProps<typeof PopoverContent>;

/**
 * A cell's editor popover, mounted the first time the cell is edited. Until then only the anchor
 * renders: a page holds hundreds of cells, and an idle Radix popover in each was a large share
 * of the grid's render time. Once mounted it stays, so closing still animates.
 */
const CellPopover = ({
	active,
	open,
	onOpenChange,
	onCancel,
	onOpenAutoFocus,
	anchor,
	className,
	children,
}: {
	active: boolean;
	open: boolean;
	/** Closing by an outside click saves; Escape cancels instead. */
	onOpenChange: (open: boolean) => void;
	onCancel: () => void;
	onOpenAutoFocus: PopoverContentProps["onOpenAutoFocus"];
	anchor: ReactElement;
	className: string;
	children: ReactNode;
}) => {
	const [mounted, setMounted] = useState(active);

	if (active && !mounted) setMounted(true);

	if (!mounted) return anchor;

	return (
		<Popover
			open={open}
			onOpenChange={onOpenChange}
		>
			<PopoverAnchor asChild>{anchor}</PopoverAnchor>
			<PopoverContent
				data-grid-cell-editor=""
				align="start"
				side="bottom"
				sideOffset={0}
				className={cn("rounded-none p-0 gap-0", className)}
				onOpenAutoFocus={onOpenAutoFocus}
				onEscapeKeyDown={(event) => {
					// Radix would close through onOpenChange(false), which saves.
					event.preventDefault();
					onCancel();
				}}
			>
				{children}
			</PopoverContent>
		</Popover>
	);
};

export interface CellVariantProps {
	cell: Cell<TableRecord, unknown>;
	table: Table<TableRecord>;
	column: ColumnInfoSchemaType;
	rowIndex: number;
	isEditing: boolean;
	isFocused: boolean;
	isSelected: boolean;
}

/** Keys an inline editor handles itself: Enter confirms, Tab confirms and moves on. */
const onEditorKeyDown = (
	event: KeyboardEvent<HTMLElement>,
	save: (direction?: "left" | "right") => void,
) => {
	if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
		event.preventDefault();
		save();
	} else if (event.key === "Tab") {
		event.preventDefault();
		save(event.shiftKey ? "left" : "right");
	}

	// The grid would move focus on these keys.
	event.stopPropagation();
};

export const TableTextCell = memo(
	({
		cell,
		table,
		column,
		rowIndex,
		isEditing,
		isFocused,
		isSelected,
		renderValue,
	}: CellVariantProps & {
		/** How the closed cell shows its value; the plain cell text when omitted. */
		renderValue?: (value: unknown) => ReactNode;
	}) => {
		const draft = useCellDraft({ cell, table, column, isEditing });
		const textareaRef = useRef<HTMLTextAreaElement>(null);
		const marker = cellMarker(draft.value);

		const onOpenAutoFocus: PopoverContentProps["onOpenAutoFocus"] = (event) => {
			event.preventDefault();

			if (textareaRef.current) {
				textareaRef.current.focus();
				const length = textareaRef.current.value.length;
				textareaRef.current.setSelectionRange(length, length);
			}
		};

		useHotkeys("enter", () => draft.save(), { enabled: draft.open });

		// Explicit values the textarea cannot express. Labels match the grid's markers; the
		// current one stays in place, pressed, so the buttons never shift between cells.
		const valueActions: { label: string; title: string; value: unknown }[] = [
			...(column.isNullable ? [{ label: "NULL", title: "Set NULL", value: null }] : []),
			...(column.dataType === "text"
				? [{ label: "EMPTY", title: "Set empty string", value: "" }]
				: []),
			...(cell.column.columnDef.meta?.hasDefault
				? [{ label: "DEFAULT", title: "Use column default", value: CELL_DEFAULT }]
				: []),
		];

		return (
			<CellPopover
				active={draft.open || isEditing}
				open={draft.open}
				onOpenChange={(open) => {
					if (!open) draft.leave();
				}}
				onCancel={draft.cancel}
				onOpenAutoFocus={onOpenAutoFocus}
				className="w-[400px]"
				anchor={
					<TableCellWrapper
						cell={cell}
						table={table}
						rowIndex={rowIndex}
						columnId={column.columnName}
						isEditing={isEditing}
						isFocused={isFocused}
						isSelected={isSelected}
						editorOpen={draft.open}
					>
						{renderValue ? renderValue(draft.value) : <CellContent value={draft.value} />}
					</TableCellWrapper>
				}
			>
				<Textarea
					ref={textareaRef}
					value={draft.text}
					onChange={(event) => draft.setText(event.target.value)}
					// Shift+Enter adds a line break.
					onKeyDown={(event) => onEditorKeyDown(event, draft.save)}
					onBlur={draft.leave}
					aria-invalid={Boolean(draft.error)}
					className="min-h-[150px] resize-none rounded-none border-0 shadow-none focus-visible:ring-0"
					placeholder={marker === "NULL" || marker === "DEFAULT" ? marker : "Enter text..."}
				/>
				{draft.error && (
					<p className="border-t px-2 py-1.5 text-xs text-destructive truncate">
						{draft.error}
					</p>
				)}
				{/* Mouse down keeps focus in the textarea, so its blur does not save typed text first. */}
				<div className="flex h-8 items-center gap-1 border-t px-1.5">
					<span className="px-1 text-[0.625rem] text-muted-foreground/70">Set</span>
					{valueActions.map((action) => {
						const isCurrent = (draft.value ?? null) === action.value;

						return (
							<Button
								key={action.label}
								variant="ghost"
								size="xs"
								aria-pressed={isCurrent}
								aria-label={action.title}
								title={action.title}
								disabled={isCurrent}
								className="font-mono disabled:opacity-100 aria-pressed:bg-muted aria-pressed:text-foreground aria-pressed:ring-1 aria-pressed:ring-border aria-pressed:ring-inset"
								onMouseDown={(event) => event.preventDefault()}
								onClick={() => draft.commit(action.value)}
							>
								{action.label}
							</Button>
						);
					})}
					<Button
						variant="ghost"
						size="xs"
						className="ml-auto"
						onMouseDown={(event) => event.preventDefault()}
						onClick={draft.cancel}
					>
						<Kbd className="h-4 min-w-4">esc</Kbd>
						Cancel
					</Button>
					<Button
						variant="ghost"
						size="xs"
						disabled={Boolean(draft.error)}
						onMouseDown={(event) => event.preventDefault()}
						onClick={() => draft.save()}
					>
						<Kbd className="h-4 min-w-4">↵</Kbd>
						Apply
					</Button>
				</div>
			</CellPopover>
		);
	},
);

TableTextCell.displayName = "TableTextCell";

/** Focuses an input as it mounts, with the caret after its value. */
const focusAtEnd = (input: HTMLInputElement | null) => {
	if (!input) return;
	input.focus();
	// Number inputs have no selection API; resetting the value moves the caret to the end.
	const current = input.value;
	input.value = "";
	input.value = current;
};

export const TableNumberCell = memo(
	({ cell, table, column, rowIndex, isEditing, isFocused, isSelected }: CellVariantProps) => {
		// The input exists only while the cell is edited; a page holds hundreds of number cells.
		// It keeps the typed text: Number() would round a bigint or numeric past 2^53.
		const draft = useCellDraft({ cell, table, column, isEditing });

		return (
			<TableCellWrapper
				cell={cell}
				table={table}
				rowIndex={rowIndex}
				columnId={column.columnName}
				isEditing={isEditing}
				isFocused={isFocused}
				isSelected={isSelected}
			>
				{draft.open ? (
					<Input
						type="number"
						variant="outline"
						ref={focusAtEnd}
						value={draft.text}
						placeholder={cellMarker(draft.value) === "NULL" ? "NULL" : undefined}
						aria-invalid={Boolean(draft.error)}
						title={draft.error}
						onChange={(event) => draft.setText(event.target.value)}
						onKeyDown={(event) => {
							if (event.key === "Escape") {
								event.preventDefault();
								event.stopPropagation();
								draft.cancel();
							} else onEditorKeyDown(event, draft.save);
						}}
						onBlur={draft.leave}
						className="size-full rounded-none border-none p-0 shadow-none hover:bg-transparent! focus-visible:ring-0 bg-transparent [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
					/>
				) : (
					<CellContent value={draft.value} />
				)}
			</TableCellWrapper>
		);
	},
);

TableNumberCell.displayName = "TableNumberCell";

// The NULL item's value. Any printable text can be an enum label (even "null"); text columns
// hold no NUL character, so no label can equal this.
const NULL_OPTION = "\u0000null";

/** A cell edited by picking one of `options`, or NULL when nullable; the select opens as editing starts. */
const TableSelectCell = memo(
	({
		cell,
		table,
		column,
		rowIndex,
		isEditing,
		isFocused,
		isSelected,
		options,
		toOption,
		fromOption,
	}: CellVariantProps & {
		options: readonly string[];
		toOption: (value: unknown) => string;
		/** Turns a picked option into the value to write; the option itself when omitted. */
		fromOption?: (option: string) => boolean;
	}) => {
		const draft = useCellDraft({ cell, table, column, isEditing });
		const isNull = draft.value === null || draft.value === undefined;

		return (
			<TableCellWrapper
				cell={cell}
				table={table}
				rowIndex={rowIndex}
				columnId={column.columnName}
				isEditing={isEditing}
				isFocused={isFocused}
				isSelected={isSelected}
				className="p-0!"
			>
				{isEditing ? (
					// Mounted only while editing, so it is open whenever it exists; closing it ends the edit.
					<Select
						value={isNull ? NULL_OPTION : toOption(draft.value)}
						onValueChange={(option) =>
							draft.commit(
								option === NULL_OPTION ? null : fromOption ? fromOption(option) : option,
							)
						}
						open
						onOpenChange={(open) => {
							if (!open) draft.end();
						}}
					>
						<SelectTrigger
							variant="outline"
							className="size-full px-2 py-1.5 rounded-none border-none p-0 shadow-none hover:bg-transparent! focus-visible:ring-0 bg-transparent [&_svg]:hidden"
						>
							<SelectValue />
						</SelectTrigger>
						<SelectContent
							data-grid-cell-editor=""
							alignOffset={-8}
							sideOffset={-8}
							className="min-w-[calc(var(--radix-select-trigger-width)+16px)]"
							onEscapeKeyDown={draft.cancel}
							onPointerDownOutside={(e) => {
								// Close the select and keep the value
								e.preventDefault();
								draft.end();
							}}
						>
							{options.map((option) => (
								<SelectItem
									key={option}
									value={option}
								>
									{option}
								</SelectItem>
							))}
							{column.isNullable && <SelectItem value={NULL_OPTION}>NULL</SelectItem>}
						</SelectContent>
					</Select>
				) : (
					<span className="flex items-center size-full px-2 py-1.5 truncate">
						<CellContent value={draft.value}>
							{isNull ? null : toOption(draft.value)}
						</CellContent>
					</span>
				)}
			</TableCellWrapper>
		);
	},
);

TableSelectCell.displayName = "TableSelectCell";

const BOOLEAN_OPTIONS = ["true", "false"];
const toBooleanOption = (value: unknown) => (value ? "true" : "false");
const fromBooleanOption = (option: string) => option === "true";
const NO_OPTIONS: string[] = [];

export const TableBooleanCell = (props: CellVariantProps) => (
	<TableSelectCell
		{...props}
		options={BOOLEAN_OPTIONS}
		toOption={toBooleanOption}
		fromOption={fromBooleanOption}
	/>
);

export const TableEnumCell = (props: CellVariantProps) => (
	<TableSelectCell
		{...props}
		options={props.column.enumValues ?? NO_OPTIONS}
		toOption={String}
	/>
);

export const TableDateCell = memo(
	({ cell, table, column, rowIndex, isEditing, isFocused, isSelected }: CellVariantProps) => {
		const draft = useCellDraft({ cell, table, column, isEditing });
		const showTime = hasTimeOfDay(column.dataTypeLabel);

		const onDateChange = (date: Date | null | undefined) => {
			const value = date ? toDateValue(date, column.dataTypeLabel) : null;

			// With a time to set, the picker stays open until it is closed.
			if (showTime) draft.stage(value);
			else draft.commit(value);
		};

		// Keys inside the picker reach the wrapper through the portal. Escape is the picker's.
		const onWrapperKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
			if (!isEditing) return;

			if (event.key === "Tab") {
				event.preventDefault();
				draft.end(event.shiftKey ? "left" : "right");
			} else if (
				event.key === "Enter" &&
				// A month or year select handles its own Enter.
				!event.defaultPrevented &&
				!(event.target as Element).closest("[role=listbox]")
			) {
				// Enter confirms like the text cell. A focused day, time or preset is picked
				// first: a click leaves focus on the button it picked.
				event.preventDefault();

				if (event.target instanceof HTMLButtonElement) event.target.click();

				draft.end();
			}
		};

		const date =
			typeof draft.value === "string" && draft.value !== ""
				? parseDateValue(draft.value)
				: undefined;

		return (
			<TableCellWrapper
				cell={cell}
				table={table}
				rowIndex={rowIndex}
				columnId={column.columnName}
				isEditing={isEditing}
				isFocused={isFocused}
				isSelected={isSelected}
				onKeyDown={onWrapperKeyDown}
				className={isEditing ? "p-0!" : undefined}
			>
				{/* The picker exists only while the cell is edited; a page holds hundreds of date
				cells, and a single click only focuses a cell, as everywhere else. */}
				{isEditing ? (
					<DatePicker
						isFormatted={false}
						icon={false}
						value={date}
						onChange={onDateChange}
						showTime={showTime}
						nullable={column.isNullable}
						open
						onOpenChange={(open) => {
							if (!open) draft.end();
						}}
						onEscapeKeyDown={draft.cancel}
						placeholder="Pick a date"
						className="size-full px-2! py-1.5! rounded-none border-none p-0 text-sm shadow-none hover:bg-transparent! focus-visible:ring-0 bg-transparent dark:bg-transparent! [&_svg]:hidden"
					/>
				) : (
					<CellContent value={draft.value}>
						{date && !Number.isNaN(date.getTime()) ? formatPickerValue(date, showTime) : null}
					</CellContent>
				)}
			</TableCellWrapper>
		);
	},
);

TableDateCell.displayName = "TableDateCell";

export const TableJsonCell = memo(
	({ cell, table, column, rowIndex, isEditing, isFocused, isSelected }: CellVariantProps) => {
		const { tabSize } = usePersonalPreferencesStore().editor;

		// The editor shows the value indented, the cell on one line.
		const draft = useCellDraft({
			cell,
			table,
			column,
			isEditing,
			toText: (value) => JSON.stringify(value, null, tabSize) ?? "",
		});

		useHotkeys("enter", () => draft.save(), { enabled: draft.open });

		return (
			<CellPopover
				active={draft.open || isEditing}
				open={draft.open}
				onOpenChange={(open) => {
					if (!open) draft.leave();
				}}
				onCancel={draft.cancel}
				// The editor focuses itself once it mounts.
				onOpenAutoFocus={(event) => event.preventDefault()}
				className="w-[440px]"
				anchor={
					<TableCellWrapper
						cell={cell}
						table={table}
						rowIndex={rowIndex}
						columnId={column.columnName}
						isEditing={isEditing}
						isFocused={isFocused}
						isSelected={isSelected}
						editorOpen={draft.open}
					>
						<CellContent value={draft.value}>{JSON.stringify(draft.value)}</CellContent>
					</TableCellWrapper>
				}
			>
				<Suspense fallback={<div className="h-[240px]" />}>
					<JsonEditor
						value={draft.text}
						onChange={draft.setText}
						onSave={() => draft.save()}
						className="h-[240px]"
					/>
				</Suspense>
				{draft.error && (
					<p className="border-t px-2 py-1.5 text-xs text-destructive truncate">
						{draft.error}
					</p>
				)}
				<div className="flex flex-col border-t">
					<Button
						variant="ghost"
						size="sm"
						disabled={Boolean(draft.error)}
						onClick={() => draft.save()}
						className="rounded-none justify-start text-xs py-4 px-2"
					>
						<Kbd className="text-xs font-normal">{isMac ? "⌘↵" : "Ctrl↵"}</Kbd>
						<span className="ml-1 text-xs">Apply</span>
					</Button>

					<Button
						variant="ghost"
						size="sm"
						onClick={draft.cancel}
						className="rounded-none justify-start text-xs py-4 px-2"
					>
						<Kbd className="text-xs font-normal">esc</Kbd>
						<span className="ml-1 text-xs">Cancel Changes</span>
					</Button>
				</div>
			</CellPopover>
		);
	},
);

TableJsonCell.displayName = "TableJsonCell";

/** A text cell whose value carries a badge that opens the referenced row in a drawer. */
export const TableForeignKeyCell = memo((props: CellVariantProps) => {
	const { referencedTable, referencedSchema, referencedColumn } = props.column;
	const [drawerValue, setDrawerValue] = useState("");
	const [drawerOpen, setDrawerOpen] = useState(false);
	// Like CellPopover: no idle drawer per cell; mount it on first open and keep it.
	const [drawerMounted, setDrawerMounted] = useState(false);

	if (drawerOpen && !drawerMounted) setDrawerMounted(true);

	// CellContent shows NULL, EMPTY and DEFAULT in place of the badge.
	const renderValue = (value: unknown) => (
		<CellContent value={value}>
			<span className="flex items-center gap-1.5 size-full overflow-hidden">
				{referencedTable && (
					<Badge
						variant="outline"
						className="shrink-0 cursor-pointer hover:bg-muted"
						onClick={(e) => {
							e.stopPropagation();
							setDrawerValue(cellText(value));
							setDrawerOpen(true);
						}}
					>
						{referencedTable}
					</Badge>
				)}
				<span className="truncate text-muted-foreground">{cellText(value)}</span>
			</span>
		</CellContent>
	);

	return (
		<>
			<TableTextCell
				{...props}
				renderValue={renderValue}
			/>
			{drawerMounted && (
				<Drawer
					open={drawerOpen}
					onOpenChange={setDrawerOpen}
				>
					<DrawerContent className="h-[70vh]">
						{referencedTable && referencedColumn && (
							<FkDrawerContent
								referencedTable={referencedTable}
								referencedSchema={referencedSchema}
								referencedColumn={referencedColumn}
								fkValue={drawerValue}
							/>
						)}
					</DrawerContent>
				</Drawer>
			)}
		</>
	);
});

TableForeignKeyCell.displayName = "TableForeignKeyCell";
