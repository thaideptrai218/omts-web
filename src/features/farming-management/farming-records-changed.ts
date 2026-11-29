"use client";
import { useEffect, useRef } from "react";

const EVENT = "omts:farming-records-changed";

/** A record of the farm (seeding, harvest, nursery) was saved from a plan: the lists behind the plan window read their rows again. */
export function announceFarmingRecordSaved() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(EVENT));
}

/** Runs `reload` every time a record is saved from a plan, so chips and lane states are current without a page refresh. */
export function useFarmingRecordsChanged(reload: () => void) {
  const latest = useRef(reload);
  useEffect(() => { latest.current = reload; });
  useEffect(() => {
    const run = () => latest.current();
    window.addEventListener(EVENT, run);
    return () => window.removeEventListener(EVENT, run);
  }, []);
}
