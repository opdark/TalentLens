"use client";

import { useEffect, useState } from "react";
import { Orb } from "@/components/interview/parts";
import s from "./practice.module.css";

/** Questions from different sectors, to show the Assistant adapts to the field. */
const QUESTIONS = [
  ["Nurse, ICU", "A patient's oxygen drops fast. What do you check first?"],
  ["Sales lead", "A big client says your price is too high. What do you say?"],
  ["Farm manager", "Rain is late this season. How do you protect the yield?"],
];

const ASK_MS = 3800; // Assistant reads the question; your mic is paused
const ANSWER_MS = 4600; // you answer; the Assistant listens

/**
 * Decorative practice scene for the hero, on a loop per question:
 * the Assistant speaks (mic paused), then the candidate answers (mic moving, Assistant listening).
 */
export function PracticeArt() {
  const [step, setStep] = useState(0); // even = asking, odd = answering
  const q = Math.floor(step / 2) % QUESTIONS.length;
  const asking = step % 2 === 0;

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = window.setTimeout(() => setStep((n) => n + 1), asking ? ASK_MS : ANSWER_MS);
    return () => window.clearTimeout(t);
  }, [step, asking]);

  const [role, text] = QUESTIONS[q];
  return (
    <div className={s.art} aria-hidden="true">
      <div className={s.phase}>
        <span className={s.live} />
        Practice session
      </div>

      <Orb mode={asking ? "speaking" : "listening"} size={148} />
      <span className={s.artState} data-who={asking ? "assistant" : "you"}>
        {asking ? "Assistant speaking" : "Listening to you"}
      </span>

      <div className={s.captions}>
        <p key={q} className={s.caption}>
          <span className={s.captionRole}>{role}</span>
          <span className={s.captionText}>&ldquo;{text}&rdquo;</span>
        </p>
      </div>

      <div className={s.you} data-on={!asking || undefined}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
          <rect x="9" y="3" width="6" height="11" rx="3" />
          <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
        </svg>
        <span className={s.wave}>
          {Array.from({ length: 24 }, (_, i) => (
            <i key={i} style={{ animationDelay: `${-((i * 0.137) % 1)}s`, animationDuration: `${0.6 + ((i * 7) % 5) * 0.12}s` }} />
          ))}
        </span>
        <span className={s.youState}>{asking ? "Paused" : "You"}</span>
      </div>
    </div>
  );
}
