import type { APIGatewayProxyHandlerV2WithJWTAuthorizer } from "aws-lambda";
import {
  CognitoIdentityProviderClient,
  AdminDeleteUserCommand,
} from "@aws-sdk/client-cognito-identity-provider";

import { prisma } from "../lib/prisma";
import { serverError, unauthorized } from "../lib/responses";

export const handler: APIGatewayProxyHandlerV2WithJWTAuthorizer = async (
  event,
) => {
  try {
    const claims = event.requestContext.authorizer?.jwt?.claims;
    if (!claims?.sub) return unauthorized("Unauthorized");

    const userId = claims.sub as string;
    const email = typeof claims.email === "string" ? claims.email : null;

    // App-owned rows first (memberships cascade from workspace ops separately).
    await prisma.$transaction([
      prisma.deviceToken.deleteMany({ where: { userId } }),
      prisma.userProfile.deleteMany({ where: { userId } }),
      prisma.membership.deleteMany({ where: { userId } }),
    ]);

    const cognito = new CognitoIdentityProviderClient({
      region: process.env.AWS_REGION,
    });

    // Prefer email username (how Amplify signs up); fall back to sub.
    const username = email?.trim() || userId;
    await cognito.send(
      new AdminDeleteUserCommand({
        UserPoolId: process.env.COGNITO_USER_POOL_ID!,
        Username: username,
      }),
    );

    return {
      statusCode: 200,
      body: JSON.stringify({
        message: "Account deleted",
        email,
        userId,
      }),
    };
  } catch (error) {
    console.error("Failed to delete account:", error);
    return serverError("Failed to delete account");
  }
};
