import { Link } from "@tanstack/react-router";
import { NAV_LINKS, SITE } from "@/lib/site";

const LINK = "transition-colors duration-150 hover:text-foreground";

export const Footer = () => {
	return (
		<footer className="border-t">
			<div className="mx-auto flex max-w-5xl flex-col gap-4 border-x px-5 py-6 text-xs text-muted-foreground md:flex-row md:items-center md:justify-between md:px-8">
				<p className="flex items-center gap-1.5">
					© 2026 {SITE.name}. Built by
					<a
						href={SITE.author.github}
						target="_blank"
						rel="noopener noreferrer"
						className={`flex items-center gap-1 text-foreground ${LINK}`}
					>
						<img
							src={SITE.author.avatar}
							alt=""
							width={14}
							height={14}
						/>
						{SITE.author.name}
					</a>
				</p>

				<nav className="flex flex-wrap gap-x-5 gap-y-2">
					{NAV_LINKS.map(({ label, ...link }) => (
						<Link
							{...link}
							key={link.to}
							className={LINK}
						>
							{label}
						</Link>
					))}
					<a
						href={SITE.github}
						target="_blank"
						rel="noopener noreferrer"
						className={LINK}
					>
						GitHub
					</a>
					<a
						href={SITE.npm}
						target="_blank"
						rel="noopener noreferrer"
						className={LINK}
					>
						npm
					</a>
				</nav>
			</div>
		</footer>
	);
};
