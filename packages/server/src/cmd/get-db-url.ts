/**
 * Get the database URL from the .env files, then process.env. Without one, the server starts
 * unconnected and the browser opens on the Connect page.
 */
export const getDatabaseUrl = (
	env: Record<string, string> | undefined,
	varName: string,
): string | undefined => env?.[varName] || process.env[varName] || undefined;
