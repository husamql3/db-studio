import type { CSSProperties } from "react";

/**
 * Colors from Monaco's built-in `vs-dark` / `vs` JSON token rules, which the db-studio Monaco
 * themes inherit, so JSON views read like the JSON editors. Backgrounds stay transparent, as in
 * those themes, and inherit the app surface.
 */
const monacoJsonTheme = (colors: {
	foreground: string;
	key: string;
	string: string;
	number: string;
	keyword: string;
	delimiter: string;
	indentGuide: string;
}): CSSProperties & Record<`--w-rjv-${string}`, string> => ({
	// Monaco's default font stacks for macOS, Windows and Linux.
	"--w-rjv-font-family": `Menlo, Monaco, Consolas, "Droid Sans Mono", "Courier New", monospace`,
	"--w-rjv-background-color": "transparent",
	"--w-rjv-color": colors.foreground,
	"--w-rjv-key-string": colors.key,
	"--w-rjv-key-number": "var(--muted-foreground)",
	"--w-rjv-quotes-color": colors.key,
	"--w-rjv-quotes-string-color": colors.string,
	"--w-rjv-type-string-color": colors.string,
	"--w-rjv-type-url-color": colors.string,
	"--w-rjv-type-int-color": colors.number,
	"--w-rjv-type-float-color": colors.number,
	"--w-rjv-type-bigint-color": colors.number,
	"--w-rjv-type-nan-color": colors.number,
	"--w-rjv-type-date-color": colors.number,
	"--w-rjv-type-boolean-color": colors.keyword,
	"--w-rjv-type-null-color": colors.keyword,
	"--w-rjv-type-undefined-color": colors.keyword,
	"--w-rjv-curlybraces-color": colors.delimiter,
	"--w-rjv-brackets-color": colors.delimiter,
	"--w-rjv-colon-color": colors.delimiter,
	"--w-rjv-ellipsis-color": "var(--muted-foreground)",
	"--w-rjv-info-color": "var(--muted-foreground)",
	"--w-rjv-copied-color": "var(--muted-foreground)",
	"--w-rjv-line-color": colors.indentGuide,
});

export const JSON_VIEW_DARK = monacoJsonTheme({
	foreground: "#D4D4D4",
	key: "#9CDCFE",
	string: "#CE9178",
	number: "#B5CEA8",
	keyword: "#CE9178",
	delimiter: "#DCDCDC",
	indentGuide: "#404040",
});

export const JSON_VIEW_LIGHT = monacoJsonTheme({
	foreground: "#000000",
	key: "#A31515",
	string: "#0451A5",
	number: "#098658",
	keyword: "#0451A5",
	delimiter: "#000000",
	indentGuide: "#D3D3D3",
});
