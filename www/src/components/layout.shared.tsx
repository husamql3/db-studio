import type { BaseLayoutProps } from "fumadocs-ui/layouts/shared";
import { FaXTwitter } from "react-icons/fa6";
import { SITE } from "@/lib/site";

export function baseOptions(): BaseLayoutProps {
	return {
		nav: {
			enabled: true,
			// Fumadocs wraps the title in its own link to `url`, so the title must not be a link.
			title: (
				<span className="flex items-center gap-2 text-sm font-semibold tracking-tight">
					<img
						src="/logo.png"
						alt=""
						width={24}
						height={24}
					/>
					db-studio
				</span>
			),
			url: "/",
		},
		themeSwitch: {
			enabled: false,
		},
		links: [
			{
				type: "icon",
				icon: <FaXTwitter className="size-4" />,
				text: "X",
				url: SITE.x,
				external: true,
			},
		],
		githubUrl: SITE.github,
		searchToggle: {
			enabled: true,
		},
	};
}
