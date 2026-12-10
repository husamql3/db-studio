import { SITE } from "@/lib/site";

export const INSTALL_COMMANDS = {
	npx: `npx ${SITE.npmPackage}`,
	pnpm: `pnpm dlx ${SITE.npmPackage}`,
	yarn: `yarn dlx ${SITE.npmPackage}`,
	bun: `bunx ${SITE.npmPackage}`,
};
