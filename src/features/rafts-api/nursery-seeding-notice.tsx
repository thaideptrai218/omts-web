"use client";
import { useCallback } from "react";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import type { ZoneOption } from "@/features/api-workspace/selected-zones-model";
import { zoneLabel } from "@/features/api-workspace/zone-label";
import { readAvailableNurseryBatches, wholePieces } from "@/features/cycles-api/nursery-batch-options";
import { useRemote } from "@/features/operations/ui";
import styles from "./nursery-seeding-notice.module.css";

/**
 * Shown on Bè nuôi after "Thả giống" of a finished nursery batch (`?nurseryBatch=<id>`): names the batch and says how it reaches a raft.
 * The link carries the id only, so the batch is looked up among the waiting batches of `zones`; when it is not found the notice stays generic.
 */
export function NurserySeedingNotice({ batchId, zones, onDismiss }: { batchId: string; zones: readonly ZoneOption[]; onDismiss(): void }) {
  const zonesKey = zones.map(zone => zone.id).join(",");
  const found = useRemote(useCallback(async (signal: AbortSignal) => {
    const reads = await Promise.all(zones.map(async zone => ({ zone, result: await readAvailableNurseryBatches(zone.id, signal) })));
    for (const { zone, result } of reads) {
      const batch = result.status === "success" ? result.data.find(item => item.id === batchId) : undefined;
      if (batch) return { status: "success" as const, data: { batch, zone } };
    }
    return { status: "success" as const, data: null };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `zones` is keyed by `zonesKey`
  }, [batchId, zonesKey])).data;
  const batch = found?.batch;
  return <div role="status" className={styles.notice}>
    <InterfaceIcon name="raft" className={styles.icon} />
    <div className={styles.text}>
      <strong>{batch ? `Đang chọn đợt ươm ${batch.code} để thả giống` : "Đang chọn một đợt ươm để thả giống"}</strong>
      {found && <span className={styles.facts}>{[found.batch.productName ?? found.batch.name, `còn ${wholePieces(found.batch.remaining)} mảnh (ước tính)`, `Vùng ${zoneLabel(found.zone)}`].filter(Boolean).join(" · ")}</span>}
      <span>Mở bè cần thả giống{batch ? " trong vùng này" : ""}, vào tab Chu kỳ nuôi. Bè chưa có chu kỳ thì bấm Bắt đầu chu kỳ nuôi với đúng loại hàu của đợt ươm. Sau đó bấm Lên kế hoạch thả giống: đợt ươm này đã được chọn sẵn trong kế hoạch.</span>
    </div>
    <button type="button" className={styles.dismiss} onClick={onDismiss}><InterfaceIcon name="close" className="size-4" />Bỏ chọn</button>
  </div>;
}
