import { createSlice } from "@reduxjs/toolkit";
import {
  loginThunk,
  rehydrateAuthThunk,
  logoutThunk,
  fetchMeThunk,
  updateMeThunk,
  completeAvatarUploadThunk,
} from "./auth.thunks";

export type AppUser = {
  id: string;
  email: string;
  displayName: string | null;
  avatarUrl: string | null;
};

export type AuthStatus =
  | "idle"
  | "loading"
  | "authenticated"
  | "unauthenticated";

type AuthState = {
  user: AppUser | null;
  status: AuthStatus;
  error: string | null;
};

const initialState: AuthState = {
  user: null,
  status: "idle",
  error: null,
};

const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {},

  extraReducers: (builder) => {
    builder

      .addCase(loginThunk.pending, (state) => {
        state.status = "loading";
        state.error = null;
      })
      .addCase(loginThunk.fulfilled, (state) => {
        state.status = "authenticated";
      })
      .addCase(loginThunk.rejected, (state, action) => {
        state.status = "unauthenticated";
        state.error = action.payload ?? "Login failed";
      })

      .addCase(rehydrateAuthThunk.pending, (state) => {
        state.status = "loading";
      })
      .addCase(rehydrateAuthThunk.fulfilled, (state) => {
        state.status = "authenticated";
      })
      .addCase(rehydrateAuthThunk.rejected, (state) => {
        state.status = "unauthenticated";
      })

      .addCase(fetchMeThunk.pending, (state) => {
        state.status = "loading";
      })
      .addCase(fetchMeThunk.fulfilled, (state, action) => {
        state.user = action.payload;
        state.status = "authenticated";
        state.error = null;
      })
      .addCase(fetchMeThunk.rejected, (state, action) => {
        state.user = null;
        state.status = "unauthenticated";
        state.error = action.payload ?? "Session expired";
      })

      .addCase(updateMeThunk.fulfilled, (state, action) => {
        state.user = action.payload;
        state.error = null;
      })
      .addCase(updateMeThunk.rejected, (state, action) => {
        state.error = action.payload ?? "Could not update profile";
      })

      .addCase(completeAvatarUploadThunk.fulfilled, (state, action) => {
        state.user = action.payload;
        state.error = null;
      })
      .addCase(completeAvatarUploadThunk.rejected, (state, action) => {
        state.error = action.payload ?? "Could not save profile photo";
      })

      .addCase(logoutThunk.fulfilled, (state) => {
        state.user = null;
        state.status = "unauthenticated";
        state.error = null;
      });
  },
});

export const authReducer = authSlice.reducer;
