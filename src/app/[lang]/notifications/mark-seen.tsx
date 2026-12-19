"use client";
// After the Notifications page opens, marks the notifications as read.
// Done from the browser, because Next.js also renders the page ahead of time (prefetch) before the user opens it.
import { useEffect } from "react";
import { markNotificationsSeen } from "./actions";

export function MarkSeen() {
  useEffect(() => {
    void markNotificationsSeen();
  }, []);
  return null;
}
