import { getNotificationsCollection } from "../../config";
import { ApiError, toObjectId } from "../../utils";
import type { INotification, NotificationType } from "./notifications.interface";

interface CreateNotificationInput {
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  link?: string;
}

const createNotification = async (
  input: CreateNotificationInput
): Promise<INotification | null> => {
  try {
    const doc: INotification = {
      userId: input.userId,
      type: input.type,
      title: input.title,
      message: input.message,
      ...(input.link ? { link: input.link } : {}),
      isRead: false,
      createdAt: new Date(),
    };

    const result = await getNotificationsCollection().insertOne(doc);
    return { ...doc, _id: result.insertedId };
  } catch (error) {
    console.warn("[notifications] Failed to create notification:", error);
    return null;
  }
};

const getUserNotifications = async (userId: string, limit = 50) => {
  const notifications = getNotificationsCollection();
  const safeLimit = Math.min(Math.max(limit, 1), 100);

  const [items, unreadCount] = await Promise.all([
    notifications
      .find({ userId })
      .sort({ createdAt: -1 })
      .limit(safeLimit)
      .toArray(),
    notifications.countDocuments({ userId, isRead: false }),
  ]);

  return {
    notifications: items,
    unreadCount,
  };
};

const markAsRead = async (id: string, userId: string) => {
  const objectId = toObjectId(id, "notification ID");
  const updated = await getNotificationsCollection().findOneAndUpdate(
    { _id: objectId, userId },
    { $set: { isRead: true } },
    { returnDocument: "after" }
  );

  if (!updated) {
    throw new ApiError(404, "Notification not found");
  }

  return updated;
};

const markAllAsRead = async (userId: string) => {
  const result = await getNotificationsCollection().updateMany(
    { userId, isRead: false },
    { $set: { isRead: true } }
  );
  return { modifiedCount: result.modifiedCount };
};

export const notificationsService = {
  createNotification,
  getUserNotifications,
  markAsRead,
  markAllAsRead,
};
