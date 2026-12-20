import { META } from "@db-studio/shared/constants";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuSub,
	DropdownMenuSubContent,
	DropdownMenuSubTrigger,
	DropdownMenuTrigger,
} from "@db-studio/ui/dropdown-menu";
import { Kbd } from "@db-studio/ui/kbd";
import { Tooltip, TooltipContent, TooltipTrigger } from "@db-studio/ui/tooltip";
import { cn } from "@db-studio/ui/utils";
import { Link } from "@tanstack/react-router";
import {
	Bug,
	Check,
	Ellipsis,
	Monitor,
	Moon,
	PanelLeft,
	Settings,
	Sparkles,
	Sun,
} from "lucide-react";
import type { ReactNode } from "react";
import { LuGithub } from "react-icons/lu";
import {
	ASSISTANT_SHORTCUT_LABEL,
	AssistantSidebar,
	preloadAssistant,
	useAssistantStatus,
} from "@/features/ai-assistant";
import { SIDEBAR_SHORTCUT, useSidebar } from "@/hooks/use-sidebar";
import { useTheme } from "@/hooks/use-theme";
import { sectionLink, useEngineSections, useOpenTable, useSection } from "@/lib/sections";
import { openAssistant } from "@/stores/assistant-request.store";
import { useOverlayStore } from "@/stores/overlay.store";
import { CONSTANTS } from "@/utils/constants";

const railTile =
	"relative flex h-12 w-full shrink-0 items-center justify-center text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";

const RailTip = ({
	label,
	shortcut,
	children,
}: {
	label: string;
	shortcut?: string;
	children: ReactNode;
}) => (
	<Tooltip>
		<TooltipTrigger asChild>{children}</TooltipTrigger>
		<TooltipContent
			side="right"
			className="flex items-center gap-2"
		>
			<p>{label}</p>
			{shortcut && <Kbd>{shortcut}</Kbd>}
		</TooltipContent>
	</Tooltip>
);

const RailSections = () => {
	const current = useSection();
	const openTable = useOpenTable();

	return useEngineSections().map((section) => {
		const Icon = section.icon;
		const isActive = current === section;

		return (
			<RailTip
				key={section.id}
				label={section.label}
			>
				<Link
					{...sectionLink(section, openTable)}
					aria-label={section.label}
					aria-current={isActive ? "page" : undefined}
					className={cn(railTile, isActive && "bg-muted text-foreground")}
				>
					<Icon className="size-5" />
				</Link>
			</RailTip>
		);
	});
};

const SidebarToggle = () => {
	const { mode, toggle } = useSidebar();

	return (
		<RailTip
			label={mode === "hidden" ? "Show sidebar" : "Hide sidebar"}
			shortcut={SIDEBAR_SHORTCUT}
		>
			<button
				type="button"
				aria-label="Toggle sidebar"
				data-sidebar-toggle
				className={railTile}
				onClick={toggle}
			>
				<PanelLeft className="size-5" />
			</button>
		</RailTip>
	);
};

const AssistantButton = () => {
	const { color, label } = useAssistantStatus();

	return (
		<RailTip
			label={label}
			shortcut={ASSISTANT_SHORTCUT_LABEL}
		>
			<button
				type="button"
				aria-label="Open AI assistant"
				className={railTile}
				onPointerEnter={preloadAssistant}
				onFocus={preloadAssistant}
				onClick={openAssistant}
			>
				<Sparkles className="size-5" />
				<span
					data-testid="chat-status-indicator"
					className={cn(
						"absolute top-2 right-2 size-2 rounded-full ring-2 ring-background",
						color,
					)}
				/>
			</button>
		</RailTip>
	);
};

const THEMES = [
	{ value: "light", label: "Light", icon: Sun },
	{ value: "dark", label: "Dark", icon: Moon },
	{ value: "system", label: "System", icon: Monitor },
] as const;

// Theme, bug report and GitHub are rarely used: one menu instead of three buttons.
const MoreMenu = () => {
	const { theme, setTheme } = useTheme();
	const ThemeIcon = THEMES.find((t) => t.value === theme)?.icon ?? Monitor;

	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<button
					type="button"
					aria-label="More"
					className={railTile}
				>
					<Ellipsis className="size-5" />
				</button>
			</DropdownMenuTrigger>

			<DropdownMenuContent
				side="right"
				align="end"
				sideOffset={8}
				className="w-48"
			>
				<DropdownMenuSub>
					<DropdownMenuSubTrigger>
						<ThemeIcon />
						Theme
					</DropdownMenuSubTrigger>
					<DropdownMenuSubContent>
						{THEMES.map(({ value, label, icon: Icon }) => (
							<DropdownMenuItem
								key={value}
								onClick={() => setTheme(value)}
							>
								<Icon />
								{label}
								{theme === value && <Check className="ml-auto" />}
							</DropdownMenuItem>
						))}
					</DropdownMenuSubContent>
				</DropdownMenuSub>
				<DropdownMenuSeparator />
				<DropdownMenuItem asChild>
					<a
						href={META.SITE_GITHUB_NEW_ISSUE_LINK}
						target="_blank"
						rel="noopener noreferrer"
					>
						<Bug />
						Report a bug
					</a>
				</DropdownMenuItem>
				<DropdownMenuItem asChild>
					<a
						href={META.SITE_GITHUB_LINK}
						target="_blank"
						rel="noopener noreferrer"
					>
						<LuGithub />
						View on GitHub
					</a>
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	);
};

const Divider = () => <div className="h-px w-full shrink-0 bg-border" />;

export const NavRail = () => {
	const { openOverlay } = useOverlayStore();
	const hasSidebar = Boolean(useSection()?.sidebar);

	return (
		<nav
			aria-label="Main"
			className="flex shrink-0 flex-col border-r border-border bg-background"
			style={{ width: CONSTANTS.RAIL_WIDTH }}
		>
			{hasSidebar && (
				<>
					<SidebarToggle />
					<Divider />
				</>
			)}
			<RailSections />
			<div className="mt-auto flex flex-col">
				<Divider />
				<AssistantButton />
				<AssistantSidebar />
				<RailTip label="Settings">
					<button
						type="button"
						aria-label="Open settings"
						className={railTile}
						onClick={() => openOverlay("settings.app")}
					>
						<Settings className="size-5" />
					</button>
				</RailTip>
				<MoreMenu />
			</div>
		</nav>
	);
};
