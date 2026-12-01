/** One way to name a zone wherever it is listed or chosen: "CODE · Name" (just the name when the zone has no code). */
export function zoneLabel(zone: { code?: string | null; name: string }) {
  return zone.code ? `${zone.code} · ${zone.name}` : zone.name;
}
