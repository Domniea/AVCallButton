import { createAsyncThunk } from "@reduxjs/toolkit";
import {
  getIdToken,
  login as amplifyLogin,
  logout as amplifyLogout,
  normalizeAuthState,
} from "@av/auth-client";
import { fetchAuthSession } from "aws-amplify/auth";
import {
  completeAvatarUpload,
  deleteAccount,
  deleteAvatar,
  fetchMe,
  updateMe,
  updatePushPrefs,
  type MeResponse,
  type PushPrefs,
} from "./auth.api";
import type { AppUser } from "./authSlice";

function toAppUser(me: MeResponse): AppUser {
  return {
    id: me.id,
    email: me.email,
    displayName: me.displayName,
    avatarUrl: me.avatarUrl,
    alertPushEnabled: me.alertPushEnabled,
    chatPushEnabled: me.chatPushEnabled,
  };
}

function httpStatus(err: unknown): number | undefined {
  if (typeof err !== "object" || err === null) return undefined;
  const response = (err as { response?: { status?: unknown } }).response;
  return typeof response?.status === "number" ? response.status : undefined;
}

function authErrorMessage(err: unknown, fallback: string): string {
  const status = httpStatus(err);
  if (status === 401 || status === 403) return "Unauthorized";
  if (status && status >= 500) {
    return "Server error loading profile. Try again in a moment.";
  }
  if (
    typeof err === "object" &&
    err !== null &&
    "response" in err &&
    (err as { response?: unknown }).response == null
  ) {
    return "Network error. Check your connection and try again.";
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

export const loginThunk = createAsyncThunk<
  void,
  { email: string; password: string },
  { rejectValue: string }
>("auth/login", async ({ email, password }, { rejectWithValue }) => {
  try {
    await normalizeAuthState();
    await amplifyLogin(email, password);
  } catch (err) {
    console.error("loginThunk failed", err);
    const name =
      err && typeof err === "object" && "name" in err
        ? String((err as { name?: unknown }).name)
        : "";
    if (name === "UserAlreadyAuthenticatedException") {
      try {
        await amplifyLogout();
        await amplifyLogin(email, password);
        return;
      } catch (retryErr) {
        console.error("loginThunk retry failed", retryErr);
        const retryMessage =
          retryErr instanceof Error && retryErr.message
            ? retryErr.message
            : "Invalid credentials";
        return rejectWithValue(retryMessage);
      }
    }
    const message =
      err instanceof Error && err.message ? err.message : "Invalid credentials";
    // Keep generic copy for wrong password; surface Cognito challenge hints.
    if (
      message === "Incorrect username or password." ||
      name === "NotAuthorizedException"
    ) {
      return rejectWithValue("Invalid credentials");
    }
    return rejectWithValue(message);
  }
});

export const fetchMeThunk = createAsyncThunk<
  AppUser,
  void,
  { rejectValue: string }
>("auth/fetchMe", async (_, { rejectWithValue }) => {
  try {
    const token = await getIdToken();

    if (!token) {
      return rejectWithValue("No access token");
    }
    return toAppUser(await fetchMe(token));
  } catch (err) {
    console.error("fetchMeThunk failed", err);
    const message = authErrorMessage(err, "Could not load profile");
    // Only clear Cognito when the token is actually rejected — a 500 /me
    // used to sign the user out and bounce them back to a blank login screen.
    if (message === "Unauthorized" || message === "No access token") {
      await normalizeAuthState();
    }
    return rejectWithValue(message);
  }
});

export const updateMeThunk = createAsyncThunk<
  AppUser,
  { displayName: string },
  { rejectValue: string }
>("auth/updateMe", async ({ displayName }, { rejectWithValue }) => {
  try {
    const token = await getIdToken();
    if (!token) return rejectWithValue("No access token");
    return toAppUser(await updateMe(token, { displayName }));
  } catch (err) {
    console.error("updateMeThunk failed:", err);
    return rejectWithValue("Could not update profile");
  }
});

export const updatePushPrefsThunk = createAsyncThunk<
  PushPrefs,
  Partial<PushPrefs>,
  { rejectValue: string }
>("auth/updatePushPrefs", async (prefs, { rejectWithValue }) => {
  try {
    const token = await getIdToken();
    if (!token) return rejectWithValue("No access token");
    return await updatePushPrefs(token, prefs);
  } catch (err) {
    console.error("updatePushPrefsThunk failed:", err);
    return rejectWithValue("Could not update notification preferences");
  }
});

export const completeAvatarUploadThunk = createAsyncThunk<
  AppUser,
  { key: string; contentType: string },
  { rejectValue: string }
>("auth/completeAvatarUpload", async (payload, { rejectWithValue }) => {
  try {
    const token = await getIdToken();
    if (!token) return rejectWithValue("No access token");
    return toAppUser(await completeAvatarUpload(token, payload));
  } catch (err) {
    console.error("completeAvatarUploadThunk failed:", err);
    return rejectWithValue("Could not save profile photo");
  }
});

export const deleteAvatarThunk = createAsyncThunk<
  AppUser,
  void,
  { rejectValue: string }
>("auth/deleteAvatar", async (_, { rejectWithValue }) => {
  try {
    const token = await getIdToken();
    if (!token) return rejectWithValue("No access token");
    return toAppUser(await deleteAvatar(token));
  } catch (err) {
    console.error("deleteAvatarThunk failed:", err);
    return rejectWithValue("Could not remove profile photo");
  }
});

export const deleteAccountThunk = createAsyncThunk<
  void,
  void,
  { rejectValue: string }
>("auth/deleteAccount", async (_, { rejectWithValue }) => {
  try {
    const token = await getIdToken();
    if (!token) return rejectWithValue("No access token");
    await deleteAccount(token);
    await amplifyLogout();
  } catch (err) {
    console.error("deleteAccountThunk failed:", err);
    return rejectWithValue("Could not delete account");
  }
});

export const logoutThunk = createAsyncThunk<
  void,
  void,
  { rejectValue: string }
>("auth/logout", async () => {
  await amplifyLogout();
});

export const rehydrateAuthThunk = createAsyncThunk<
  void,
  void,
  { rejectValue: string }
>("auth/rehydrate", async (_, { rejectWithValue }) => {
  try {
    const session = await fetchAuthSession();
    if (!session.tokens?.idToken) {
      return rejectWithValue("No active session");
    }
  } catch {
    await normalizeAuthState();
    return rejectWithValue("No active session");
  }
});
