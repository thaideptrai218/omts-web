import styles from "./plans.module.css";

/**
 * A warning of a row: only a ⚠ icon, the sentence in its tooltip (and read out by a screen reader), never an extra line under the row, so every row keeps one height. Nothing is shown without a warning.
 */
export function WarningMark({ warnings }: { warnings: readonly string[] }) {
  if (!warnings.length) return null;
  const text = warnings.join("\n");
  return <span role="img" tabIndex={0} className={styles.warnMark} aria-label={`Cảnh báo: ${warnings.join(" ")}`} title={text}>⚠</span>;
}
