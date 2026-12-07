"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { VercountProvider } from "@vercount/react";

export function Counters({ children }: { children: ReactNode }) {
	const pathname = usePathname();
	return <VercountProvider pathname={pathname}>{children}</VercountProvider>;
}
