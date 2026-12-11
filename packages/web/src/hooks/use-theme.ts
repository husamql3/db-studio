import { useLayoutEffect, useSyncExternalStore } from "react";
import { resolveTheme, subscribeToSystemTheme, systemPrefersDark } from "@/lib/theme";
import { usePersonalPreferencesStore } from "@/stores/personal-preferences.store";

export function useTheme() {
	const { theme, setTheme, toggleTheme } = usePersonalPreferencesStore();
	const prefersDark = useSyncExternalStore(subscribeToSystemTheme, systemPrefersDark);
	const resolvedTheme = resolveTheme(theme, prefersDark);

	return {
		theme,
		resolvedTheme,
		isDark: resolvedTheme === "dark",
		setTheme,
		toggleTheme,
	};
}

/** Applies the resolved theme to the page; the root route calls it once. */
export const useApplyTheme = () => {
	const { resolvedTheme } = useTheme();

	// A layout effect, so the first frame already has the stored theme.
	useLayoutEffect(() => {
		const root = document.documentElement;
		// Without this, every color transition fires at once and the theme change smears.
		const freeze = document.createElement("style");
		freeze.textContent = "*,*::before,*::after{transition:none!important}";
		document.head.appendChild(freeze);
		root.classList.toggle("dark", resolvedTheme === "dark");
		// Native controls and scrollbars follow color-scheme, which index.html starts as dark.
		root.style.colorScheme = resolvedTheme;
		// Force a style flush so the new colors apply while transitions are off.
		void getComputedStyle(root).color;
		const frame = requestAnimationFrame(() => freeze.remove());

		return () => {
			cancelAnimationFrame(frame);
			freeze.remove();
		};
	}, [resolvedTheme]);
};
