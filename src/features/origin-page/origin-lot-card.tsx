import site from "@/features/public-site/public-site.module.css";
import type { ProvenanceLot } from "@/server/public/origin-page-schema";
import type { OriginCopy } from "./origin-copy";
import { formatOriginDate } from "./origin-format";
import { ShieldCheckIcon, UndoIcon } from "./origin-icons";
import { OriginLotStages } from "./origin-lot-stages";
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
        <h2 id={`lot-${lot.lotCode}`} className={s.lotTitle}>{copy.lot} {lot.lotCode}</h2>
        <span className={`${site.chip} ${s.badgeWithdrawn}`}><UndoIcon />{copy.withdrawn}</span>
      </header>
      <Products lot={lot} copy={copy} />
      {/* MSG-ORIGIN-01 nguyên văn từ API; lý do thu hồi không bao giờ có trong dữ liệu công khai. */}
      <p className={s.withdrawnNote} role="note">{lot.message}</p>
      {lot.withdrawalDate ? <p className={s.withdrawnDate}>{copy.withdrawnOn}: <time dateTime={lot.withdrawalDate}>{formatOriginDate(lot.withdrawalDate)}</time></p> : null}
    </article>
  );
}

/**
 * Một lô của hóa đơn. Hóa đơn chỉ có một lô thì hiện thẳng; có nhiều lô thì mỗi lô là một khối mở ra được, lô đầu mở sẵn,
 * dòng tóm tắt đủ để phân biệt các lô khi đang đóng.
 */
export function OriginLotCard({ lot, copy, only, open }: Props & { only: boolean; open: boolean }) {
  if (lot.originState === "Withdrawn" || !lot.origin) return <WithdrawnLot lot={lot} copy={copy} />;
  const title = (
    <span className={s.cardHead}>
      <h2 id={`lot-${lot.lotCode}`} className={s.lotTitle}>{copy.lot} {lot.lotCode}</h2>
      <span className={site.chip}><ShieldCheckIcon />{copy.valid}</span>
    </span>
  );
  if (only) return <article className={s.card} aria-labelledby={`lot-${lot.lotCode}`}>{title}<OriginLotStages lot={lot} copy={copy} /></article>;
  const { origin } = lot;
  return (
    <details className={`${s.card} ${s.lotDetails}`} open={open}>
      <summary>
        {title}
        <span className={s.lotLine}>{[...lot.products, origin.zoneName, `${copy.raft} ${origin.raftCode}`, `${copy.harvested} ${formatOriginDate(origin.harvestDate)}`].join(" · ")}</span>
      </summary>
      <OriginLotStages lot={lot} copy={copy} />
    </details>
  );
}
