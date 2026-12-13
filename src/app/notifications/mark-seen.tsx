"use client";
// Posle otvaranja stranice Notifications beleži da su obaveštenja pročitana.
// Radi se iz browsera, jer Next.js stranicu renderuje i unapred (prefetch), kad je korisnik još nije otvorio.
import { useEffect } from "react";
import { markNotificationsSeen } from "./actions";

export function MarkSeen() {
  useEffect(() => {
    void markNotificationsSeen();
  }, []);
  return null;
}
