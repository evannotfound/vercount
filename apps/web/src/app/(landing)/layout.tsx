import type { ReactNode } from "react";
import { Counters } from "./counters";

export default function LandingLayout({ children }: { children: ReactNode }) {
	return <Counters>{children}</Counters>;
}
