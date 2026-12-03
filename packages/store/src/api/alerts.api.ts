import { getApiClient } from "./client";
import { withRetry } from "./retry";

export type AlertPriority = "HIGH" | "MEDIUM";
export type AlertStatus =
  | "OPEN"
  | "ACKNOWLEDGED"
  | "RESOLVED"
  | "CLOSED"
  | "CANCELLED"
  | "COMPLETED"
  | "REOPENED"
  | "REJECTED";

export type AlertRequesterType = "PRESENTER" | "ATTENDEE";

export type AlertSummary = {
  id: string;
  eventId: string;
  roomId: string;
  kind: string;
  message: string | null;
  priority: AlertPriority;
  status: AlertStatus;
  createdAt: string;
  updatedAt: string;
  acknowledgedAt: string | null;
  acknowledgedBy: string | null;
  resolvedAt: string | null;
  resolvedBy: string | null;
  backupRequestedAt?: string | null;
  backupRequestedBy?: string | null;
  /** Presenter/staff vs attendee (null = unlabeled / legacy). */
  requesterType?: string | null;
  /** Room ∪ zone coverage headcount (for Claim button visibility). */
  coverageMemberCount?: number;
};

export type RoomAlertProjection = {
  id: string;
  currentPriority: AlertPriority | null;
  currentAlertId: string | null;
  activeAlertCount: number;
  statusUpdatedAt: string | null;
};

export type ResolveAlertResult = {
  alreadyResolved: boolean;
  alert: AlertSummary;
  room: RoomAlertProjection;
};

export type AlertBoardDrivingAlert = {
  id: string;
  priority: AlertPriority;
  message: string | null;
  status: AlertStatus;
  createdAt: string;
  requesterType?: string | null;
  acknowledgedBy?: string | null;
  backupRequestedAt?: string | null;
};

export type AlertBoardRoom = {
  id: string;
  name: string;
  zoneId: string | null;
  zoneName: string | null;
  currentPriority: AlertPriority | null;
  currentAlertId: string | null;
  activeAlertCount: number;
  statusUpdatedAt: string | null;
  drivingAlert: AlertBoardDrivingAlert | null;
};

export type AlertBoardCounts = {
  urgent: number;
  pending: number;
  clear: number;
};

export type AlertBoardResponse = {
  counts: AlertBoardCounts;
  rooms: AlertBoardRoom[];
};

export type RoomAlertsResponse = {
  room: {
    id: string;
    name: string;
    zoneId: string | null;
    zoneName: string | null;
    currentPriority: AlertPriority | null;
    currentAlertId: string | null;
    activeAlertCount: number;
    statusUpdatedAt: string | null;
    coverageMemberCount?: number;
  };
  alerts: AlertSummary[];
};

export type ClaimAlertResult = {
  alreadyClaimed: boolean;
  alert: AlertSummary;
  room: RoomAlertProjection & { id: string };
};

export type RequestBackupResult = {
  alert: AlertSummary;
  notifiedCount: number;
  room: RoomAlertProjection & { id: string };
};

/** Event-wide alert row (Alerts tab list). */
export type EventAlertListItem = AlertSummary & {
  roomName: string;
  zoneId: string | null;
  zoneName: string | null;
};

export type EventAlertListCounts = {
  active: number;
  pending: number;
  urgent: number;
  resolved: number;
  all: number;
};

export type EventAlertListResponse = {
  counts: EventAlertListCounts;
  alerts: EventAlertListItem[];
};

export async function resolveEventAlert(
  token: string,
  eventId: string,
  alertId: string,
): Promise<ResolveAlertResult> {
  const api = getApiClient();
  const res = await api.post<ResolveAlertResult>(
    `/events/${encodeURIComponent(eventId)}/alerts/${encodeURIComponent(alertId)}/resolve`,
    {},
    { headers: { Authorization: `Bearer ${token}` } },
  );
  return res.data;
}

export async function claimEventAlert(
  token: string,
  eventId: string,
  alertId: string,
): Promise<ClaimAlertResult> {
  const api = getApiClient();
  const res = await api.post<ClaimAlertResult>(
    `/events/${encodeURIComponent(eventId)}/alerts/${encodeURIComponent(alertId)}/claim`,
    {},
    { headers: { Authorization: `Bearer ${token}` } },
  );
  return res.data;
}

export async function requestEventAlertBackup(
  token: string,
  eventId: string,
  alertId: string,
): Promise<RequestBackupResult> {
  const api = getApiClient();
  const res = await api.post<RequestBackupResult>(
    `/events/${encodeURIComponent(eventId)}/alerts/${encodeURIComponent(alertId)}/request-backup`,
    {},
    { headers: { Authorization: `Bearer ${token}` } },
  );
  return res.data;
}

export async function fetchEventAlertBoard(
  token: string,
  eventId: string,
): Promise<AlertBoardResponse> {
  const api = getApiClient();
  const res = await api.get<AlertBoardResponse>(
    `/me/events/${encodeURIComponent(eventId)}/alert-board`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  return res.data;
}

export async function fetchRoomActiveAlerts(
  token: string,
  eventId: string,
  roomId: string,
): Promise<RoomAlertsResponse> {
  const api = getApiClient();
  return withRetry(
    async () => {
      const res = await api.get<RoomAlertsResponse>(
        `/me/events/${encodeURIComponent(eventId)}/rooms/${encodeURIComponent(roomId)}/alerts`,
        { headers: { Authorization: `Bearer ${token}` } },
      );
      return res.data;
    },
    { attempts: 3, delayMs: 700 },
  );
}

export async function fetchEventAlerts(
  token: string,
  eventId: string,
): Promise<EventAlertListResponse> {
  const api = getApiClient();
  const res = await api.get<EventAlertListResponse>(
    `/me/events/${encodeURIComponent(eventId)}/alerts`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  return res.data;
}

export type LeadAlertPushPrefs = {
  canMuteLeadAlerts: boolean;
  muteUntil: string | null;
};

export async function fetchLeadAlertPushPrefs(
  token: string,
  eventId: string,
): Promise<LeadAlertPushPrefs> {
  const api = getApiClient();
  const res = await api.get<LeadAlertPushPrefs>(
    `/me/events/${encodeURIComponent(eventId)}/alert-push-prefs`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  return res.data;
}

export async function updateLeadAlertPushPrefs(
  token: string,
  eventId: string,
  muteUntil: string | null,
): Promise<LeadAlertPushPrefs> {
  const api = getApiClient();
  const res = await api.put<LeadAlertPushPrefs>(
    `/me/events/${encodeURIComponent(eventId)}/alert-push-prefs`,
    { muteUntil },
    { headers: { Authorization: `Bearer ${token}` } },
  );
  return res.data;
}
