import { createAsyncThunk } from "@reduxjs/toolkit";
import {
  getIdToken,
  login as amplifyLogin,
  logout as amplifyLogout,
  normalizeAuthState,
} from "@av/auth-client";
import { fetchAuthSession } from "aws-amplify/auth";
import { fetchMe, updateMe } from "./auth.api";
import type { AppUser } from "./authSlice";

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
    const me = await fetchMe(token);

    return me;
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
    return await updateMe(token, { displayName });
  } catch (err) {
    console.error("updateMeThunk failed:", err);
    return rejectWithValue("Could not update profile");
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

