import type { DataModel } from "@db-studio/shared/types";

/** Starter prompts for an empty chat, naming the connected database's own tables where it has any. */
export const starterSuggestions = (dataModel: DataModel, tables: string[]): string[] => {
	const [first, second] = tables;

	if (dataModel === "key-value") {
		return [
			"Summarize the key patterns in this database",
			"Which keys have no expiry set?",
			"Find the largest keys without blocking the server",
			"Write a command to scan keys by prefix",
			"Explain the data types stored here",
		];
	}

	if (dataModel === "document") {
		if (!first) {
			return [
				"Help me design my first collection",
				"How should I model one-to-many data in documents?",
				"Write a sample document insert",
			];
		}

		return [
			`Show the 10 most recent documents in ${first}`,
			`What fields do documents in ${first} have?`,
			`Write an aggregation that groups ${first} by a field`,
			...(second ? [`How do ${first} and ${second} reference each other?`] : []),
			`Suggest indexes for common ${first} queries`,
		];
	}

	if (!first) {
		return [
			"Help me design a schema for my app",
			"Write a CREATE TABLE with a primary key and timestamps",
			"Explain the SQL features this database supports",
		];
	}

	return [
		`Show the latest 10 rows from ${first}`,
		`What columns are in ${first}?`,
		...(second
			? [
					`How are ${first} and ${second} related?`,
					`Write a JOIN between ${first} and ${second}`,
				]
			: []),
		"Count the rows in every table",
		`Suggest useful indexes for ${first}`,
		`Help me write a safe UPDATE on ${first}`,
	];
};
