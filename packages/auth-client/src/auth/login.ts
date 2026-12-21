import { signIn } from "aws-amplify/auth";

/**
 * Amplify v6 does not throw on incomplete sign-in (new-password / MFA / confirm).
 * Callers must treat a missing session as failure — otherwise fetchMe sees "No access token".
 */
export async function login(email: string, password: string): Promise<void> {
  const result = await signIn({
    username: email,
    password,
    options: {
      authFlowType: "USER_PASSWORD_AUTH",
    },
  });

  if (result.isSignedIn) return;

  const step = result.nextStep?.signInStep ?? "UNKNOWN";
  if (step === "CONFIRM_SIGN_IN_WITH_NEW_PASSWORD_REQUIRED") {
    throw new Error(
      "Cognito requires a new password for this account. Set a permanent password in the Cognito console (or AdminSetUserPassword), then try again.",
    );
  }
  if (step === "CONFIRM_SIGN_UP") {
    throw new Error("Confirm this account’s email before signing in.");
  }
  throw new Error(`Sign-in incomplete (${step}).`);
}
