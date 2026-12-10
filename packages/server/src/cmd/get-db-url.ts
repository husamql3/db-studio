/**
 * Get the database URL from process.env, then the .env files, so a variable set in the shell
 * overrides both files. Without one, the server starts unconnected and the browser opens on the
 * Connect page.
 */
export const getDatabaseUrl = (
	env: Record<string, string> | undefined,
	varName: string,
): string | undefined => process.env[varName] || env?.[varName] || undefined;
