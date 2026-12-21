import type { WorkspaceSummary } from "@av/store";

export function workspaceDisplayName(
  ws: Pick<WorkspaceSummary, "name" | "type">,
) {
  if (ws.type !== "personal") return ws.name;
  // API may still return the internal id-suffixed name before rewrite.
  if (!ws.name || ws.name.startsWith("Personal –")) return "Personal";
  // Home personal → "Personal"; guest personal → "Adam D.'s workspace" (or legacy label).
  return ws.name;
}
