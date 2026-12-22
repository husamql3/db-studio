import { slowConnectionHint } from "@db-studio/shared/constants";
import { useEffect, useState } from "react";

/** Sonner unmounts the loading message on success or failure, stopping the clock. */
export const ConnectionProgress = ({ label }: { label: string }) => {
	const [seconds, setSeconds] = useState(0);
	useEffect(() => {
		const started = Date.now();

		const timer = setInterval(
			() => setSeconds(Math.floor((Date.now() - started) / 1000)),
			1000,
		);

		return () => clearInterval(timer);
	}, []);

	const hint = slowConnectionHint(seconds);

	return hint ? `${label} ${hint}.` : label;
};
