import { updatePassword as amplifyUpdatePassword } from "aws-amplify/auth";

export async function updatePassword(
  oldPassword: string,
  newPassword: string,
): Promise<void> {
  await amplifyUpdatePassword({ oldPassword, newPassword });
}
