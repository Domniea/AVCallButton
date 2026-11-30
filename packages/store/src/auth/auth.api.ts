import { getApiClient } from "../api/client";

export type MeResponse = {
  id: string;
  email: string;
  displayName: string | null;
};

export async function fetchMe(token: string): Promise<MeResponse> {
  const api = getApiClient();
  const res = await api.get<MeResponse>("/me", {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  return {
    id: res.data.id,
    email: res.data.email,
    displayName: res.data.displayName ?? null,
  };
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

  return {
    id: res.data.id,
    email: res.data.email,
    displayName: res.data.displayName ?? null,
  };
}
