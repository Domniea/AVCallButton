import type { APIGatewayProxyHandlerV2WithJWTAuthorizer } from "aws-lambda";

import { assertRosterEntry } from "../../lib/assertRosterEntry";
import {
  LEAD_ALERT_MUTE_MAX_MS,
  parseMuteUntilInput,
} from "../../lib/alerts/leadAlertMute";
import { roleRank } from "../../lib/permissions";
import { prisma } from "../../lib/prisma";
import {
  badRequest,
  forbidden,
  methodNotAllowed,
  serverError,
} from "../../lib/responses";

function formatPrefs(entry: {
  eventRank: number;
  leadAlertMuteUntil: Date | null;
}) {
  const canMuteLeadAlerts = entry.eventRank >= roleRank.lead;
  const muteUntil = entry.leadAlertMuteUntil;
  const active =
    muteUntil != null && muteUntil.getTime() > Date.now() ? muteUntil : null;

  return {
    canMuteLeadAlerts,
    muteUntil: active?.toISOString() ?? null,
  };
}

export const handler: APIGatewayProxyHandlerV2WithJWTAuthorizer = async (
  event,
) => {
  try {
    const claims = event.requestContext.authorizer.jwt.claims;
    const userId = claims.sub as string;
    const eventId = event.pathParameters?.eventId?.trim();
    if (!eventId) return badRequest("Missing eventId");

    const method = (event.requestContext.http?.method ?? "GET").toUpperCase();
    const entry = await assertRosterEntry(userId, eventId);

    if (method === "GET") {
      return {
        statusCode: 200,
        body: JSON.stringify(formatPrefs(entry)),
      };
    }

    if (method !== "PUT" && method !== "PATCH") {
      return methodNotAllowed("Use GET or PUT");
    }

    if (entry.eventRank < roleRank.lead) {
      return forbidden("Only event leads can mute lead alert pushes");
    }

    if (!event.body) return badRequest("Missing request body");
    let body: unknown;
    try {
      body = JSON.parse(event.body);
    } catch {
      return badRequest("Invalid JSON");
    }
    if (typeof body !== "object" || body === null) {
      return badRequest("Invalid body");
    }

    const muteUntil = parseMuteUntilInput(
      (body as Record<string, unknown>).muteUntil,
    );
    if (muteUntil === undefined) {
      return badRequest("muteUntil must be an ISO timestamp or null");
    }

    if (muteUntil != null) {
      const now = Date.now();
      if (muteUntil.getTime() <= now) {
        return badRequest("muteUntil must be in the future");
      }
      if (muteUntil.getTime() - now > LEAD_ALERT_MUTE_MAX_MS) {
        return badRequest("muteUntil is too far in the future");
      }
    }

    const updated = await prisma.eventAssignment.update({
      where: { id: entry.id },
      data: { leadAlertMuteUntil: muteUntil },
    });

    return {
      statusCode: 200,
      body: JSON.stringify(formatPrefs(updated)),
    };
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_ON_ROSTER") {
      return forbidden("Not on event roster");
    }
    console.error("Failed to handle alert push prefs:", error);
    return serverError("Failed to update alert push preferences");
  }
};
