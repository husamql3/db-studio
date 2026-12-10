import { addDays, format, startOfDay } from "date-fns";
import { CalendarIcon } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import type { DropdownNavProps, DropdownProps } from "react-day-picker";
import { cn } from "../utils";
import { Button } from "./button";
import { Calendar } from "./calendar";
import { Input } from "./input";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";
import { ScrollArea } from "./scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./select";

function CalendarDropdown({ onChange, options, value }: DropdownProps) {
	return (
		<Select
			onValueChange={(value) => {
				onChange?.({
					target: { value: String(value) },
				} as React.ChangeEvent<HTMLSelectElement>);
			}}
			value={String(value)}
		>
			<SelectTrigger className="h-8 w-fit font-medium first-letter:capitalize focus:ring-0 focus:ring-offset-0">
				<SelectValue />
			</SelectTrigger>
			<SelectContent>
				{options?.map((option) => (
					<SelectItem
						key={option.value}
						value={String(option.value)}
					>
						{option.label}
					</SelectItem>
				))}
			</SelectContent>
		</Select>
	);
}

function CalendarDropdownNav({ children }: DropdownNavProps) {
	return <div className="flex w-full items-center gap-2">{children}</div>;
}

/** A picked date as the picker shows it unformatted, which is also how the grid shows it. */
export const formatPickerValue = (date: Date, showTime: boolean) =>
	format(date, showTime ? "yyyy-MM-dd HH:mm:ss" : "yyyy-MM-dd");

const ISO_TEXT =
	/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?)?\s*(?:(Z)|([+-])(\d{2}):?(\d{2})?)?$/i;

/**
 * Typed or pasted ISO text as a date: `YYYY-MM-DD`, then an optional ` HH:mm[:ss[.fff]]` or
 * `THH:mm...`, then an optional `Z` or offset. Without a zone it is local wall-clock time.
 * Undefined when the text is not such a date, including days and times that do not exist.
 */
const parsePickerText = (text: string) => {
	const match = ISO_TEXT.exec(text.trim());

	if (!match) return undefined;

	const [
		,
		year,
		month,
		day,
		hours = "0",
		minutes = "0",
		seconds = "0",
		fraction = "",
		...zone
	] = match;

	const [utcZone, offsetSign, offsetHours, offsetMinutes = "0"] = zone;
	const ms = Number(fraction.slice(0, 3).padEnd(3, "0"));
	const fields = [+year, +month - 1, +day, +hours, +minutes, +seconds] as const;
	// UTC has no DST gaps, so a field that rolled over (Feb 30, 24:00) is the only mismatch.
	const utc = new Date(Date.UTC(...fields, ms));

	const exists =
		utc.getUTCFullYear() === fields[0] &&
		utc.getUTCMonth() === fields[1] &&
		utc.getUTCDate() === fields[2] &&
		utc.getUTCHours() === fields[3] &&
		utc.getUTCMinutes() === fields[4] &&
		utc.getUTCSeconds() === fields[5];

	if (!exists) return undefined;

	if (utcZone) return utc;

	if (!offsetSign) return new Date(...fields, ms);

	// Real offsets run from -12:00 to +14:00.
	if (+offsetHours > 14 || +offsetMinutes > 59) return undefined;
	const offset = (offsetSign === "-" ? -1 : 1) * (+offsetHours * 60 + +offsetMinutes);

	return new Date(utc.getTime() - offset * 60_000);
};

interface DatePickerProps {
	value?: Date | null;
	onChange?: (date: Date | null | undefined) => void;
	placeholder?: string;
	className?: string;
	disabled?: boolean;
	startYear?: number;
	endYear?: number;
	icon?: boolean;
	isFormatted?: boolean;
	showTime?: boolean;
	/** Offers the NULL preset. */
	nullable?: boolean;
	modal?: boolean;
	/** Controls the calendar; leave unset to let the trigger open and close it. */
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
	/** Replaces closing on Escape. */
	onEscapeKeyDown?: () => void;
}

export function DatePicker({
	value,
	onChange,
	placeholder = "Pick a date",
	className,
	disabled,
	startYear = 1980,
	endYear = new Date().getFullYear() + 10,
	icon = true,
	isFormatted = true,
	showTime = false,
	nullable = false,
	modal,
	open: openProp,
	onOpenChange,
	onEscapeKeyDown,
}: DatePickerProps) {
	const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
	const open = openProp ?? uncontrolledOpen;

	// Typed text that is not committed yet; null shows the value.
	const [draft, setDraft] = useState<string | null>(null);
	const [invalid, setInvalid] = useState(false);
	const errorId = useId();

	const setOpen = (next: boolean) => {
		if (!next) {
			setDraft(null);
			setInvalid(false);
		}

		setUncontrolledOpen(next);
		onOpenChange?.(next);
	};

	const pick = (date: Date | null) => {
		setDraft(null);
		setInvalid(false);
		onChange?.(date);
	};

	const [today] = useState<Date>(() => new Date());

	const hours = value ? value.getHours() : 0;
	const minutes = value ? value.getMinutes() : 0;
	const seconds = value ? value.getSeconds() : 0;

	const handleSelect = (date: Date) => {
		if (value) {
			date.setHours(
				value.getHours(),
				value.getMinutes(),
				value.getSeconds(),
				value.getMilliseconds(),
			);
		}

		pick(date);

		if (!showTime) {
			setOpen(false);
		}
	};

	const handleTimeChange = (type: "hours" | "minutes" | "seconds", val: number) => {
		const newDate = value ? new Date(value) : new Date();

		if (type === "hours") newDate.setHours(val);

		if (type === "minutes") newDate.setMinutes(val);

		if (type === "seconds") newDate.setSeconds(val);
		pick(newDate);
	};

	const handlePreset = (preset: "NULL" | "NOW" | "TODAY" | "YESTERDAY" | "TOMORROW") => {
		const today = startOfDay(new Date());

		switch (preset) {
			case "NULL":
				pick(null);
				break;
			case "NOW":
				pick(new Date());
				break;
			case "TODAY":
				pick(today);
				break;
			case "YESTERDAY":
				pick(addDays(today, -1));
				break;
			case "TOMORROW":
				pick(addDays(today, 1));
				break;
		}
	};

	const hoursArray = Array.from({ length: 24 }, (_, i) => i);
	const minutesArray = Array.from({ length: 60 }, (_, i) => i);
	const secondsArray = Array.from({ length: 60 }, (_, i) => i);

	const validValue = value && !Number.isNaN(value.getTime()) ? value : undefined;
	const textFormat = showTime ? "YYYY-MM-DD HH:mm:ss" : "YYYY-MM-DD";

	/** Commits typed text; false when it is not a date, which keeps the text to fix. */
	const commitDraft = () => {
		if (draft === null) return true;
		const date = draft.trim() === "" && nullable ? null : parsePickerText(draft);

		if (date === undefined) {
			setInvalid(true);

			return false;
		}

		pick(date);

		return true;
	};

	const onTextKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
		// A prevented Enter is left alone by the grid cell around the picker.
		if (event.key === "Enter") {
			event.preventDefault();

			if (commitDraft()) setOpen(false);
		} else if (event.key === "Tab" && !commitDraft()) {
			// Text that is not a date keeps focus here, away from the cell's Tab navigation.
			event.preventDefault();
			event.stopPropagation();
		}
	};

	const displayValue = validValue
		? isFormatted
			? showTime
				? format(validValue, "dd/MM/yyyy HH:mm:ss")
				: format(validValue, "dd/MM/yyyy")
			: formatPickerValue(validValue, showTime)
		: value === null
			? "NULL"
			: placeholder;

	return (
		<Popover
			modal={modal}
			open={open}
			onOpenChange={setOpen}
		>
			<PopoverTrigger asChild>
				<Button
					variant="outline"
					className={cn(
						"w-full justify-start text-left font-normal",
						!value && "text-muted-foreground",
						className,
					)}
					disabled={disabled}
				>
					{icon && <CalendarIcon className="mr-2 size-4" />}
					{displayValue}
				</Button>
			</PopoverTrigger>
			<PopoverContent
				className="w-auto p-0"
				align="end"
				onEscapeKeyDown={
					onEscapeKeyDown &&
					((event) => {
						event.preventDefault();
						onEscapeKeyDown();
					})
				}
			>
				<div className="flex flex-col gap-1 border-b p-2">
					<Input
						aria-label={showTime ? "Date and time" : "Date"}
						aria-invalid={invalid || undefined}
						aria-describedby={invalid ? errorId : undefined}
						placeholder={textFormat}
						value={draft ?? (validValue ? formatPickerValue(validValue, showTime) : "")}
						onChange={(event) => {
							setDraft(event.target.value);
							setInvalid(false);
						}}
						onFocus={(event) => event.currentTarget.select()}
						onKeyDown={onTextKeyDown}
						className="font-mono"
					/>
					{invalid && (
						<p
							id={errorId}
							className="text-destructive text-xs"
						>
							Not a valid date. Use {textFormat}.
						</p>
					)}
				</div>
				<div className="flex">
					<div className="flex flex-col gap-1 p-2 border-r">
						{nullable && (
							<Button
								variant="ghost"
								size="sm"
								className="justify-start text-xs h-7"
								onClick={() => handlePreset("NULL")}
							>
								NULL
							</Button>
						)}
						<Button
							variant="ghost"
							size="sm"
							className="justify-start text-xs h-7"
							onClick={() => handlePreset("NOW")}
						>
							NOW
						</Button>
						<Button
							variant="ghost"
							size="sm"
							className="justify-start text-xs h-7"
							onClick={() => handlePreset("TODAY")}
						>
							TODAY
						</Button>
						<Button
							variant="ghost"
							size="sm"
							className="justify-start text-xs h-7"
							onClick={() => handlePreset("YESTERDAY")}
						>
							YESTERDAY
						</Button>
						<Button
							variant="ghost"
							size="sm"
							className="justify-start text-xs h-7"
							onClick={() => handlePreset("TOMORROW")}
						>
							TOMORROW
						</Button>
					</div>
					<Calendar
						components={{ Dropdown: CalendarDropdown, DropdownNav: CalendarDropdownNav }}
						defaultMonth={value || today}
						hideNavigation
						mode="single"
						// Clicking the selected day would otherwise deselect it; NULL is the only clear.
						required
						onSelect={handleSelect}
						selected={value || undefined}
						startMonth={new Date(startYear, 0)}
						endMonth={new Date(endYear, 11)}
					/>
					{showTime && (
						<div className="flex border-l">
							<TimeColumn
								label="H"
								values={hoursArray}
								selected={hours}
								onChange={(val) => handleTimeChange("hours", val)}
							/>
							<TimeColumn
								label="M"
								values={minutesArray}
								selected={minutes}
								onChange={(val) => handleTimeChange("minutes", val)}
							/>
							<TimeColumn
								label="S"
								values={secondsArray}
								selected={seconds}
								onChange={(val) => handleTimeChange("seconds", val)}
							/>
						</div>
					)}
				</div>
			</PopoverContent>
		</Popover>
	);
}

function TimeColumn({
	label,
	values,
	selected,
	onChange,
}: {
	label: string;
	values: number[];
	selected: number;
	onChange: (val: number) => void;
}) {
	const itemRefs = useRef<Map<number, HTMLButtonElement>>(new Map());

	useEffect(() => {
		const selectedRef = itemRefs.current.get(selected);

		if (selectedRef) {
			selectedRef.scrollIntoView({ block: "center", behavior: "auto" });
		}
	}, [selected]);

	return (
		<div className="flex flex-col">
			<div className="px-3 py-2 text-xs font-medium text-muted-foreground text-center border-b">
				{label}
			</div>
			<ScrollArea className="h-[224px]">
				<div className="flex flex-col p-1">
					{values.map((val) => (
						<button
							key={val}
							ref={(el) => {
								if (el) itemRefs.current.set(val, el);
							}}
							type="button"
							onClick={() => onChange(val)}
							className={cn(
								"w-10 h-8 text-sm rounded-md hover:bg-accent flex items-center justify-center",
								selected === val && "bg-primary text-primary-foreground hover:bg-primary",
							)}
						>
							{val.toString().padStart(2, "0")}
						</button>
					))}
				</div>
			</ScrollArea>
		</div>
	);
}
