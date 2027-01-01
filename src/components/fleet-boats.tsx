"use client";
import type { ReactNode } from "react";
import { setBoats, type Boat } from "@/lib/boats";

/** Hands the server's boat list to the screens inside it, before any of them is drawn. */
export function FleetBoats({ boats, children }: { boats: Boat[]; children: ReactNode }) {
  setBoats(boats);
  return children;
}
