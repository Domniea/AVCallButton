import { getApiClient } from "../api/client";

export type MeResponse = {
  id: string;
  email: string;
  displayName: string | null;
  avatarUrl: string | null;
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
