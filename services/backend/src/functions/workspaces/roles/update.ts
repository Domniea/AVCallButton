import type { APIGatewayProxyHandlerV2WithJWTAuthorizer } from "aws-lambda";

import { authorize } from "../../lib/authorization";
import { prisma } from "../../lib/prisma";
import {
  badRequest,
  forbidden,
  methodNotAllowed,
  serverError,
} from "../../lib/responses";
import { DEFAULT_WORKSPACE_ROLES } from "../../lib/workspaceRoles";

const ALLOWED_RANKS = new Set(
  DEFAULT_WORKSPACE_ROLES.map((r) => r.rank as number),
);

type RolePatch = { rank?: unknown; name?: unknown };

function parseRolePatches(raw: unknown): { rank: number; name: string }[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new Error("INVALID_ROLES");
  }

  const out: { rank: number; name: string }[] = [];
  const seen = new Set<number>();

  for (const item of raw as RolePatch[]) {
    const rank = typeof item.rank === "number" ? item.rank : Number(item.rank);
    if (!Number.isInteger(rank) || !ALLOWED_RANKS.has(rank)) {
      throw new Error("INVALID_RANK");
    }
    if (seen.has(rank)) {
      throw new Error("DUPLICATE_RANK");
    }
    seen.add(rank);

    if (
      !item.name ||
      typeof item.name !== "string" ||
      item.name.trim().length < 1 ||
      item.name.trim().length > 40
    ) {
      throw new Error("INVALID_NAME");
    }
    out.push({ rank, name: item.name.trim() });
  }

  return out;
}

export const handler: APIGatewayProxyHandlerV2WithJWTAuthorizer = async (
  event,
) => {
  try {
    if (event.requestContext.http.method !== "PATCH") {
      return methodNotAllowed("Use PATCH");
    }

    const claims = event.requestContext.authorizer.jwt.claims;
    const userId = claims.sub as string;

    const workspaceId = event.pathParameters?.workspaceId;
    if (!workspaceId) {
      return badRequest("Missing workspaceId");
    }

    if (!event.body) {
      return badRequest("Missing request body");
    }

    let patches: { rank: number; name: string }[];
    try {
      const body = JSON.parse(event.body) as { roles?: unknown };
      patches = parseRolePatches(body.roles);
    } catch (err) {
      if (err instanceof Error) {
        if (err.message === "INVALID_RANK") {
          return badRequest("Each role rank must be 2, 4, 6, 8, or 10");
        }
        if (err.message === "DUPLICATE_RANK") {
          return badRequest("Duplicate role ranks in request");
        }
        if (err.message === "INVALID_NAME") {
          return badRequest("Each role name must be 1–40 characters");
        }
      }
      return badRequest("roles must be a non-empty array of { rank, name }");
    }

    await authorize(userId, workspaceId, "workspace:update");

    const workspace = await prisma.workspace.findUnique({
      where: { id: workspaceId },
      select: { type: true },
    });
    if (!workspace) {
      return badRequest("Workspace not found");
    }
    if (workspace.type !== "org") {
      return forbidden("Rank names can only be customized on organization workspaces");
    }

    await prisma.$transaction(
      patches.map((p) =>
        prisma.workspaceRole.update({
          where: {
            workspaceId_rank: { workspaceId, rank: p.rank },
          },
          data: { name: p.name },
        }),
      ),
    );

    const roles = await prisma.workspaceRole.findMany({
      where: { workspaceId },
      orderBy: { rank: "asc" },
      select: {
        uuid: true,
        rank: true,
        name: true,
        description: true,
      },
    });

    return {
      statusCode: 200,
      body: JSON.stringify({ roles }),
    };
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "NOT_AUTHORIZED") {
        return forbidden("Not a member of this workspace");
      }
      if (error.message === "FORBIDDEN") {
        return forbidden("Manager or owner required");
      }
    }
    console.error("Failed to update workspace roles:", error);
    return serverError("Failed to update workspace roles");
  }
};
