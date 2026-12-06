import type { PrismaClient } from "@prisma/client";

type DbClient = Pick<PrismaClient, "userProfile">;

/** Batch-load UserProfile.displayName by Cognito user id. */
export async function displayNamesByUserIds(
  db: DbClient,
  userIds: Array<string | null | undefined>,
): Promise<Map<string, string>> {
  const unique = [
    ...new Set(
      userIds.filter((id): id is string => typeof id === "string" && id.length > 0),
    ),
  ];
  if (unique.length === 0) return new Map();

  const profiles = await db.userProfile.findMany({
    where: { userId: { in: unique } },
    select: { userId: true, displayName: true },
  });

  return new Map(
    profiles
      .filter((p) => p.displayName.trim().length > 0)
      .map((p) => [p.userId, p.displayName.trim()] as const),
  );
}
