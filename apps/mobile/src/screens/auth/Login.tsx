import React, { useEffect } from "react";
import { VStack } from "../../../components/ui/layout";
import { useDispatch, useSelector } from "react-redux";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { BaseInput } from "../../../components/BaseInput";
import { BaseButton } from "../../../components/BaseButton";
import { AuthLayout } from "../../../components/AuthLayout";
import { ThemeToggle } from "../../../components/ThemeToggle";
import { LoadingScreen } from "../../../components/LoadingScreen";

import { RHFInput } from "@av/forms/src/controllers/RHFInput";
import { useAppForm } from "@av/forms/src/useAppForm";
import {
  loginSchema,
  type LoginSchema,
} from "@av/forms/src/schemas/auth/loginSchema";

import type { AppDispatch, RootState } from "@av/store";
import { fetchMeThunk, logoutThunk, loginThunk } from "@av/store/src/auth";
import type { AuthStackParamList } from "../../navigation/types";

type LoginNav = NativeStackNavigationProp<AuthStackParamList, "login">;

export default function Login() {
  const dispatch = useDispatch<AppDispatch>();
  const navigation = useNavigation<LoginNav>();

  const authStatus = useSelector((state: RootState) => state.auth.status);
  const authError = useSelector((state: RootState) => state.auth.error);

  const form = useAppForm(loginSchema, {
    email: "",
    password: "",
  });

  const {
    control,
    handleSubmit,
    setError,
    clearErrors,
    formState: { isSubmitting },
  } = form;

  useEffect(() => {
    if (!authError || authError === "Invalid credentials") return;
    setError("password", { type: "server", message: authError });
  }, [authError, setError]);

  const onSubmit = async (values: LoginSchema) => {
    clearErrors();
    try {
      await dispatch(
        loginThunk({
          email: values.email,
          password: values.password,
        }),
      ).unwrap();
      await dispatch(fetchMeThunk()).unwrap();
      // RootNavigator ternary switches to MainNavigator on authenticated.
      // PendingInviteRedirect opens invite if a token is stored.
    } catch (err) {
      console.error("Login failed", err);
      const message =
        typeof err === "string" && err !== "Invalid credentials"
          ? err
          : "Incorrect email or password.";
      setError("password", { type: "server", message });
      // Only force Cognito sign-out when credentials themselves failed.
      if (err === "Invalid credentials") {
        dispatch(logoutThunk());
      }
    }
  };

  // Bootstrap only — do not treat in-flight login as a full-screen session check.
  if (authStatus === "idle") {
    return <LoadingScreen message="Checking session…" />;
  }

  if (authStatus === "authenticated") {
    return null;
  }

  return (
    <AuthLayout
      title="Call Button"
      subtitle="Sign in to continue"
      brandMarkSize="hero"
    >
      <VStack space={4}>
        <RHFInput
          control={control}
          name="email"
          label="Email"
          Component={BaseInput}
          componentProps={{
            placeholder: "Enter your email",
            autoCapitalize: "none",
          }}
        />

        <RHFInput
          control={control}
          name="password"
          label="Password"
          Component={BaseInput}
          componentProps={{
            placeholder: "Enter your password",
            type: "password",
          }}
        />

        <BaseButton
          title={isSubmitting ? "Signing in..." : "Sign In"}
          onPress={handleSubmit(onSubmit)}
          variety="primary"
        />

        <BaseButton
          title="Create account"
          variety="secondary"
          onPress={() => navigation.navigate("signup")}
        />
      </VStack>

      <ThemeToggle />
    </AuthLayout>
  );
}
