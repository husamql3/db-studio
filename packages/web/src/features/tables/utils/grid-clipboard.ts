const quote = (value: string) =>
	/[\t\n\r"]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;

/** Tab-separated text that spreadsheets paste into the same cells. */
export const toClipboardText = (rows: string[][]) =>
	rows.map((row) => row.map(quote).join("\t")).join("\n");

/**
 * Spreadsheet clipboard text to rows of cells. Unlike the CSV import, a blank line is a row
 * with one empty cell, and only a cell that starts with a quote is quoted.
 */
export const parseClipboardText = (text: string): string[][] => {
	const rows: string[][] = [];
	let row: string[] = [];
	let i = 0;
	const input = text.replace(/\r?\n$/, "");

	while (i <= input.length) {
		let cell = "";

		if (input[i] === '"') {
			const end = input.indexOf('"', i + 1);

			// An opening quote without a closing one is a literal character.
			if (end === -1) {
				cell = input.slice(i);
				i = input.length;
			} else {
				for (i++; i < input.length; i++) {
					if (input[i] === '"' && input[i + 1] === '"') {
						cell += '"';
						i++;
					} else if (input[i] === '"') {
						i++;
						break;
					} else cell += input[i];
				}
			}
		}

		while (i < input.length && input[i] !== "\t" && input[i] !== "\n" && input[i] !== "\r") {
			cell += input[i++];
		}

		row.push(cell);

		if (input[i] === "\t") {
			i++;
			continue;
		}

		rows.push(row);
		row = [];
		i += input[i] === "\r" && input[i + 1] === "\n" ? 2 : 1;
	}

	return rows;
};
