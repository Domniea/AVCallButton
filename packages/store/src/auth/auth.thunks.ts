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
  fetchMe,
  updateMe,
  type MeResponse,
} from "./auth.api";
import type { AppUser } from "./authSlice";

function toAppUser(me: MeResponse): AppUser {
  return {
    id: me.id,
    email: me.email,
    displayName: me.displayName,
    avatarUrl: me.avatarUrl,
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
