export type PushNotification = {
  title: string;
  body: string;
  data?: {
    /** Discriminator for clients (`alert` | `chat`). */
    type?: "alert" | "chat";
    alertId?: string;
    eventId?: string;
    roomId?: string;
    workspaceId?: string;
    /** Alert urgency when type is an alert push. */
    priority?: "HIGH" | "MEDIUM";
    /** e.g. backup_requested */
    action?: string;
    url?: string;
    threadId?: string;
    /** Chat thread display title for deep link. */
    title?: string;
  };
};
