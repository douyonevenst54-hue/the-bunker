"use client";
import { useRef, useState } from "react";
import type { Room } from "@/lib/rooms/types";
import type { PracticeRef } from "@/lib/scoring";
import { advancePractice, practiceCard } from "@/lib/roomPractice";
import { useLang } from "./LangProvider";
import Icon from "./Icon";

export default function RoomPractice({ room, misses, passed }: { room: Room; misses: PracticeRef[]; passed?: boolean }) {
  const { lang, t } = useLang();
  const ht = lang === "ht";
  const [queue, setQueue] = useState<number[] | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const focusTitle = () => requestAnimationFrame(() => heading.current?.focus());
  const start = () => {
    setQueue(misses.map((_, i) => i));
    setPicked(null);
    focusTitle();
  };
  if (!queue) return <button type="button" className="btn" onClick={start}>
    {ht ? "Pratike sa w te rate yo" : "Practice missed decisions"} ({misses.length})
  </button>;
  if (!queue.length) return <section style={{ marginTop: 16 }}>
    <h3 tabIndex={-1} ref={heading} style={{ color: "var(--good)" }}>
      {ht ? "Ou korije tout erè yo!" : "You corrected every missed decision!"}
    </h3>
    <p>{passed ? (ht ? "Nòt ofisyèl ou rete menm jan an." : "Your official score is unchanged.") : (ht ? "Nòt ou rete menm jan an. Rejwe chanm nan pou w pase." : "Your score is unchanged. Replay the room to pass.")}</p>
    <button type="button" className="btn ghost" onClick={start}>{ht ? "Pratike ankò" : "Practice again"}</button>
  </section>;

  const ref = misses[queue[0]];
  const card = practiceCard(room, ref, lang, [t("use"), t("skip"), t("avoid")]);
  const answered = picked !== null;
  const right = answered && card.correct.includes(picked);
  const instruction = ref.stage === "sort" ? t("s1t") : card.icon
    ? (ht ? "Ki kote w ta mete sa a?" : "Where would you put this?") : card.scene;
  return <section style={{ marginTop: 18 }}>
    <div className="stage">{ht ? "Pratik" : "Practice"} · {misses.length - queue.length}/{misses.length} {ht ? "korije" : "corrected"}</div>
    <progress aria-label={ht ? "Pwogrè nan pratik la" : "Practice progress"} value={misses.length - queue.length}
      max={misses.length} style={{ width: "100%", accentColor: "var(--good)" }} />
    <h3 ref={heading} tabIndex={-1} style={{ marginTop: 10 }}>
      {instruction} <br />{card.icon && <Icon e={card.icon} />} {card.prompt}
    </h3>
    <div className="opts">
      {card.choices.map((choice, i) => {
        const good = answered && card.correct.includes(i);
        const bad = picked === i && !good;
        return <button type="button" key={i} disabled={answered}
          className={"opt" + (good ? " right" : bad ? " wrong" : "")}
          onClick={() => { setPicked(i); requestAnimationFrame(() => next.current?.focus()); }}>
          {good ? "✓ " : bad ? "✗ " : ""}{choice}
        </button>;
      })}
    </div>
    <div role="status" aria-atomic="true">
      {answered && <p id="practice-feedback" style={{ marginTop: 12 }}>
        <b>{right ? t("right") : t("wrong")}.</b>{" "}
        {!right && <>{ht ? "Bon repons" : "Correct answer"} — {card.correct.map(i => card.choices[i]).join(" / ")}. </>}
        {card.why}
      </p>}
    </div>
    {answered && <button type="button" ref={next} aria-describedby="practice-feedback" className="btn" onClick={() => {
      setQueue(advancePractice(queue, right));
      setPicked(null);
      focusTitle();
    }}>{!right && queue.length === 1 ? (ht ? "Eseye ankò" : "Try again") :
      right && queue.length === 1 ? (ht ? "Fini pratik la" : "Finish practice") : t("next")}</button>}
  </section>;
}
