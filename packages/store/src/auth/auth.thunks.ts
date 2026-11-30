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
    return rejectWithValue("Invalid credentials");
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
    await normalizeAuthState();
    return rejectWithValue("Unauthorized");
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
    await fetchAuthSession();
  } catch {
    await normalizeAuthState();
    return rejectWithValue("No active session");
  }
});
