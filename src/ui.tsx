import type { ReactNode } from "react";
export { Button } from "./components/ui/button";

export type Tone = "muted" | "mint" | "amber" | "red" | "info" | "violet";

export function Badge({
  children,
  tone = "muted",
}: {
  children: ReactNode;
  tone?: Tone;
}) {
  return <span className={"badge " + tone}>{children}</span>;
}

export const time = (at: number) =>
  new Date(at).toLocaleTimeString("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

export const num = (v: number) => v.toLocaleString("en-IN");

/** Percentage of a whole, guarded against a zero denominator. */
export const share = (part: number, whole: number) =>
  whole > 0 ? Math.round((part / whole) * 100) : 0;

export const statusTone = (status: string): Tone =>
  status === "Held"
    ? "red"
    : status === "Awaiting approval"
      ? "amber"
      : status === "Cancelled"
        ? "muted"
        : "mint";
