import styles from "./skeleton.module.css";

type Shape =
  "dashboard" | "form" | "people" | "card" | "homes" | "rail" | "chat" | "photo" | "more" | "score";

export function Skeleton({
  shape = "people",
  label = "Loading",
}: {
  shape?: Shape;
  label?: string;
}) {
  const lines = (
    <span className={styles.lines}>
      <span />
      <span />
    </span>
  );
  const card = (
    <span className={styles.card}>
      <span className={styles.cover} />
      {lines}
    </span>
  );
  return (
    <div role="status" className={styles.root}>
      <span className={styles.sr}>{label}</span>
      <div className={styles[shape]} aria-hidden="true">
        {shape === "dashboard" && (
          <>
            {lines}
            <span className={styles.hero} />
            <span className={styles.tiles}>
              {card}
              {card}
            </span>
          </>
        )}
        {shape === "form" && (
          <>
            {lines}
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className={styles.field} />
            ))}
          </>
        )}
        {shape === "people" &&
          [0, 1, 2, 3].map((i) => (
            <span key={i} className={styles.row}>
              <span className={styles.avatar} />
              {lines}
            </span>
          ))}
        {shape === "rail" && [0, 1, 2, 3].map((i) => <span key={i} className={styles.avatar} />)}
        {shape === "homes" && (
          <>
            {card}
            {card}
            {card}
          </>
        )}
        {shape === "card" && card}
        {shape === "score" && (
          <>
            <span className={styles.ring} />
            {lines}
            {lines}
          </>
        )}
        {shape === "chat" && (
          <>
            <span />
            <span />
            <span />
            <span />
          </>
        )}
      </div>
    </div>
  );
}
