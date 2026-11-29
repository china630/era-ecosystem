import type { ReactNode } from "react";
import { PlatformAppsShell } from "../../../components/platform/platform-apps-shell";

/** Shared Control Home chrome for register, tasks, routes, archive, and case detail. */
export default function DocumentsLayout({ children }: { children: ReactNode }) {
  return <PlatformAppsShell>{children}</PlatformAppsShell>;
}
