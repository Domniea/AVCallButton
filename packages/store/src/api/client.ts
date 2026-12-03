import type { AxiosInstance } from "axios";

import { reportNetworkFailure, reportNetworkSuccess } from "./networkGate";

let api: AxiosInstance | null = null;
let interceptorsAttached = false;

export function initApiClient(instance: AxiosInstance) {
  api = instance;
  // Track connectivity for background poll backoff. Do not block user-initiated
  // requests here — badge/Ably callers check `isNetworkGateOpen()` themselves.
  if (!interceptorsAttached) {
    interceptorsAttached = true;
    instance.interceptors.response.use(
      (response) => {
        reportNetworkSuccess();
        return response;
      },
      (error) => {
        reportNetworkFailure(error);
        return Promise.reject(error);
      },
    );
  }
}

export function getApiClient(): AxiosInstance {
  if (!api) {
    throw new Error("API client not initialized");
  }
  return api;
}
