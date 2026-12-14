"use client";

import type { ReactNode } from "react";
import { useParams, usePathname } from "next/navigation";
import { useSelector } from "react-redux";

import type { RootState } from "@av/store";
import { canAccessWorkspaceDash } from "@av/store";

import { WorkspaceAppShell } from "@/components/workspace/WorkspaceAppShell";

/**
 * Workspace tools shell for INTERNAL members.
 * Event routes keep EventAppShell. EXTERNAL seats get a flat events page (no org dash).
 */
export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  const params = useParams();
  const pathname = usePathname();
  const workspaceId = params.workspaceId as string;
  const workspace = useSelector((state: RootState) =>
    state.workspace.workspaces.find((w) => w.workspaceId === workspaceId),
  );

  if (pathname.includes("/event/")) {
    return <>{children}</>;
  }

  if (!canAccessWorkspaceDash(workspace)) {
    return <>{children}</>;
  }

  return (
    <WorkspaceAppShell workspaceId={workspaceId}>{children}</WorkspaceAppShell>
  );
}
