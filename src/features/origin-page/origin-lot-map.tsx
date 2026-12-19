"use client";
import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import { parseZoneBoundary, type MapZone } from "@/features/farming-api/zone-map-contract";
import type { ProvenanceLot } from "@/server/public/origin-page-schema";
import s from "./origin-lot.module.css";

const VietMapView = dynamic(() => import("@/features/farming-api/vietmap-view"), { ssr: false, loading: () => <div className={s.mapLoading} aria-hidden="true" /> });

type Origin = NonNullable<ProvenanceLot["origin"]>;

function boundaryOf(raw: string | null | undefined) {
  if (!raw) return null;
  try { return parseZoneBoundary(JSON.parse(raw)); } catch { return null; }
}

/**
 * Where the lot was farmed, on Vietmap (it draws Vietnam's sea borders): the licensed area of the zone and a pin on the raft.
 * A zone without a boundary shows its own pin when the raft has no position; with nothing to place the map is left out.
 * It starts when it scrolls into view: in a lot that is still folded it would open at zero size, and every map costs map quota.
 */
export function OriginLotMap({ origin }: { origin: Origin }) {
  const zones = useMemo<MapZone[]>(() => {
    const boundary = boundaryOf(origin.zoneBoundaryGeoJson), map = origin.map;
    const raftPlaced = map?.source === "Raft";
    if (!boundary && !map) return [];
    return [{
      id: "zone", code: origin.zoneName, name: origin.zoneName, statusId: 101, status: "", boundary,
      latitude: !boundary && map && !raftPlaced ? map.latitude : null,
      longitude: !boundary && map && !raftPlaced ? map.longitude : null,
      rafts: raftPlaced ? [{ id: "raft", code: origin.raftCode, latitude: map.latitude, longitude: map.longitude }] : [],
    }];
  }, [origin]);
  const box = useRef<HTMLDivElement>(null), [seen, setSeen] = useState(false);
  useEffect(() => {
    if (!box.current || seen) return;
    const observer = new IntersectionObserver((entries) => { if (entries.some((entry) => entry.isIntersecting)) setSeen(true); }, { rootMargin: "200px" });
    observer.observe(box.current);
    return () => observer.disconnect();
  }, [seen]);
  if (zones.length === 0) return null;
  return <div ref={box} className={s.map}>{seen ? <VietMapView zones={zones} publicView /> : <div className={s.mapLoading} aria-hidden="true" />}</div>;
}
