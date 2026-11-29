import type { WorkspaceSummary } from "@av/store";

export function workspaceDisplayName(
  ws: Pick<WorkspaceSummary, "name" | "type">,
) {
  if (ws.type === "personal") {
    // API rewrites guest personal workspaces to this label.
    if (ws.name === "Shared workspace") return "Shared workspace";
    return "Personal";
  }
  return ws.name;
}
