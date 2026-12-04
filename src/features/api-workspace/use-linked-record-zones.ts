"use client";
import { useState } from "react";
import type { ZoneFilter } from "./zone-filter";

/**
 * The zones a list asks for while it may be showing the record a link named: none while the search box still holds the linked code, so the zones the header
 * happens to hold cannot hide that record (the API still limits the list to the zones the account may view). As soon as the reader searches for something else
 * or picks other zones, the header selection applies again.
 */
export function useLinkedRecordZones(linkedCode: string, search: string, filter: Pick<ZoneFilter, "ready" | "apiZoneIds">): string | undefined {
  const [held, setHeld] = useState<{ ids: string | undefined; released: boolean }>();
  if (linkedCode && filter.ready) {
    if (!held) setHeld({ ids: filter.apiZoneIds, released: false });
    else if (!held.released && (held.ids !== filter.apiZoneIds || search !== linkedCode)) setHeld({ ...held, released: true });
  }
  return linkedCode && search === linkedCode && !held?.released ? undefined : filter.apiZoneIds;
}
