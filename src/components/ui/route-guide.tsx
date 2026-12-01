"use client";
import { usePathname } from "next/navigation";
import { routeGuides } from "./route-guides";
import { ScreenGuide } from "./screen-guide";

/** The "?" of the screens listed in route-guides. A new path starts its own guide from the first step. */
export function RouteGuide() {
  const path = usePathname();
  const steps = path ? routeGuides[path] : undefined;
  return steps ? <ScreenGuide key={path} id={`route:${path}`} steps={steps} onlyPresent /> : null;
}
