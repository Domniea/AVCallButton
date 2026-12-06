import { getApiClient } from "../api/client";

export type MeResponse = {
  id: string;
  email: string;
  displayName: string | null;
  avatarUrl: string | null;
  alertPushEnabled: boolean;
  chatPushEnabled: boolean;
};

export type PushPrefs = {
  alertPushEnabled: boolean;
  chatPushEnabled: boolean;
};

export type RequestAvatarUploadInput = {
  contentType: string;
  sizeBytes: number;
  originalName?: string;
};

export type RequestAvatarUploadResponse = {
  key: string;
  uploadUrl: string;
  expiresIn: number;
  headers: { "Content-Type": string };
};

function normalizeMe(data: MeResponse): MeResponse {
  return {
    id: data.id,
    email: data.email,
    displayName: data.displayName ?? null,
    avatarUrl: data.avatarUrl ?? null,
    alertPushEnabled: data.alertPushEnabled !== false,
    chatPushEnabled: data.chatPushEnabled !== false,
  };
}

export async function fetchMe(token: string): Promise<MeResponse> {
  const api = getApiClient();
  const res = await api.get<MeResponse>("/me", {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  return normalizeMe(res.data);
}

export async function updateMe(
  token: string,
  data: { displayName: string },
): Promise<MeResponse> {
  const api = getApiClient();
  const res = await api.put<MeResponse>("/me", data, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  return normalizeMe(res.data);
}

export async function updatePushPrefs(
  token: string,
  data: Partial<PushPrefs>,
): Promise<PushPrefs> {
  const api = getApiClient();
  const res = await api.put<PushPrefs>("/me/push-prefs", data, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return {
    alertPushEnabled: res.data.alertPushEnabled !== false,
    chatPushEnabled: res.data.chatPushEnabled !== false,
  };
}

export async function deleteAccount(token: string): Promise<void> {
  const api = getApiClient();
  await api.delete("/account", {
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function requestAvatarUpload(
  token: string,
  data: RequestAvatarUploadInput,
): Promise<RequestAvatarUploadResponse> {
  const api = getApiClient();
  const res = await api.post<RequestAvatarUploadResponse>("/me/avatar", data, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return res.data;
}

export async function completeAvatarUpload(
  token: string,
  data: { key: string; contentType: string },
): Promise<MeResponse> {
  const api = getApiClient();
  const res = await api.post<MeResponse>("/me/avatar/complete", data, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return normalizeMe(res.data);
}

export async function deleteAvatar(token: string): Promise<MeResponse> {
  const api = getApiClient();
  const res = await api.delete<MeResponse>("/me/avatar", {
    headers: { Authorization: `Bearer ${token}` },
  });
  return normalizeMe(res.data);
}
