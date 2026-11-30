/**
 * Delete all chat messages and clear thread read cursors.
 * Threads / memberships are kept so inbox structure remains.
 *
 *   yarn --cwd services/backend tsx --env-file=.env scripts/clearChatMessages.ts
 */
import { prisma } from "../src/functions/lib/prisma";

async function main() {
  const before = await prisma.chatMessage.count();

  // Break FK from members → last read message before deleting messages.
  const clearedReads = await prisma.chatThreadMember.updateMany({
    data: { lastReadMessageId: null },
  });

  const deleted = await prisma.chatMessage.deleteMany({});

  console.log(
    JSON.stringify(
      {
        messagesBefore: before,
        messagesDeleted: deleted.count,
        membersReadCleared: clearedReads.count,
      },
      null,
      2,
    ),
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
