import { fetchAuthSession, getCurrentUser } from "aws-amplify/auth";
import { logout } from "./logout";

/** Clear a half-alive Cognito session so the next signIn can succeed. */
export async function normalizeAuthState() {
  try {
    const session = await fetchAuthSession();
    if (session.tokens) {
      await logout();
      return;
    }
  } catch {
    // fall through — still try getCurrentUser / signOut
  }

  // Amplify can report a signed-in user with no usable tokens.
  try {
    await getCurrentUser();
    await logout();
  } catch {
    // not signed in
  }
}
