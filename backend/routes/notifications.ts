import { Router, type Response } from "express";
import { requireAuth, type AuthenticatedRequest } from "../auth.ts";
import { StoreError, type BriefStore } from "../store.ts";

function handleError(res: Response, err: unknown, fallback: string) {
  if (err instanceof StoreError) {
    res.status(err.status).json({ error: err.message, code: err.code });
    return;
  }
  res.status(500).json({ error: fallback, code: "INTERNAL_ERROR" });
}

export function createNotificationsRouter(store: BriefStore) {
  const router = Router();
  router.use("/notifications", requireAuth);

  router.get("/notifications", async (req: AuthenticatedRequest, res) => {
    try {
      const notifications = await store.listNotifications(
        req.authUser!.id,
        req.accessToken!,
      );
      const unreadCount = notifications.filter((n) => !n.isRead).length;
      res.setHeader("Cache-Control", "no-store");
      res.json({ notifications, unreadCount });
    } catch (err) {
      handleError(res, err, "Could not load notifications.");
    }
  });

  router.patch("/notifications/:id/read", async (req: AuthenticatedRequest, res) => {
    try {
      const ok = await store.markNotificationRead(
        req.authUser!.id,
        String(req.params.id),
        req.accessToken!,
      );
      if (!ok) {
        res.status(404).json({ error: "Notification not found.", code: "NOT_FOUND" });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      handleError(res, err, "Could not update notification.");
    }
  });

  router.post("/notifications/read-all", async (req: AuthenticatedRequest, res) => {
    try {
      await store.markAllNotificationsRead(req.authUser!.id, req.accessToken!);
      res.json({ ok: true });
    } catch (err) {
      handleError(res, err, "Could not mark notifications read.");
    }
  });

  return router;
}
