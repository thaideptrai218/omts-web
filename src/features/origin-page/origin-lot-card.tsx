import site from "@/features/public-site/public-site.module.css";
import type { ProvenanceLot } from "@/server/public/origin-page-schema";
import type { OriginCopy } from "./origin-copy";
import { formatOriginDate } from "./origin-format";
import { ShieldCheckIcon, UndoIcon } from "./origin-icons";
import { originPlaces, OriginLotStages } from "./origin-lot-stages";
import farm from "./origin-farm.module.css";
import s from "./origin-lot.module.css";

type Props = { lot: ProvenanceLot; copy: OriginCopy };

function Products({ lot, copy }: Props) {
  if (lot.products.length === 0) return null;
  return <p className={s.products}>{copy.products}: <strong>{lot.products.join(", ")}</strong></p>;
}

function WithdrawnLot({ lot, copy }: Props) {
  return (
    <article className={`${s.card} ${s.cardWithdrawn}`} aria-labelledby={`lot-${lot.lotCode}`}>
      <header className={s.cardHead}>
        <h3 id={`lot-${lot.lotCode}`} className={s.lotTitle}>{copy.lot} {lot.lotCode}</h3>
        <span className={`${site.chip} ${s.badgeWithdrawn}`}><UndoIcon />{copy.withdrawn}</span>
      </header>
      <Products lot={lot} copy={copy} />
      {/* MSG-ORIGIN-01 nguyên văn từ API; lý do thu hồi không bao giờ có trong dữ liệu công khai. */}
      <p className={s.withdrawnNote} role="note">{lot.message}</p>
      {lot.withdrawalDate ? <p className={s.withdrawnDate}>{copy.withdrawnOn}: <time dateTime={lot.withdrawalDate}>{formatOriginDate(lot.withdrawalDate)}</time></p> : null}
    </article>
  );
}

/** Một lô hiện đủ thông tin tại chỗ: tóm tắt (nơi nuôi, thời gian nuôi, nước, xuất xứ giống) rồi lần lượt từng công đoạn từ con giống đến lúc giao hàng. */
export function OriginLotCard({ lot, copy }: Props) {
  if (lot.originState === "Withdrawn" || !lot.origin) return <WithdrawnLot lot={lot} copy={copy} />;
  const { origin } = lot;
  const water = origin.farm?.water ?? [];
  const firstSeeding = origin.seedings.map((x) => x.seedingDate).sort()[0];
  return (
    <div className={farm.stack}>
      <article className={s.card} aria-labelledby={`lot-${lot.lotCode}`}>
        <header className={s.cardHead}>
          <h3 id={`lot-${lot.lotCode}`} className={s.lotTitle}>{copy.lot} {lot.lotCode}</h3>
          <span className={site.chip}><ShieldCheckIcon />{copy.valid}</span>
        </header>
        <Products lot={lot} copy={copy} />
        <dl className={s.facts}>
          <div><dt>{copy.zone}</dt><dd>{origin.zoneName}</dd></div>
          <div><dt>{copy.raft}</dt><dd>{origin.raftCode}</dd></div>
          <div className={s.wide}><dt>{copy.seededToHarvested}</dt><dd>
            {firstSeeding ? `${formatOriginDate(firstSeeding)} → ` : ""}{formatOriginDate(origin.harvestDate)}
            {origin.daysOfFarming == null ? null : <> · {origin.daysOfFarming} {copy.days}</>}
          </dd></div>
          {water.length ? <div className={s.wide}><dt>{copy.waterSummary}</dt><dd>{copy.waterInThreshold(water.filter((w) => w.withinThreshold).length, water.length)}</dd></div> : null}
          <div className={s.wide}><dt>{copy.originPlace}</dt><dd>{originPlaces(origin.seedings, copy)}</dd></div>
        </dl>
      </article>
      <OriginLotStages lot={lot} copy={copy} />
    </div>
  );
}
