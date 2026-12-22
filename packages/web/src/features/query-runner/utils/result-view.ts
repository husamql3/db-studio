export const RESULT_VIEWS = ["table", "json"] as const;

export type ResultView = (typeof RESULT_VIEWS)[number];
