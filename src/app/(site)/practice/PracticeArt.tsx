import s from "./practice.module.css";

/** Questions from different sectors cycle in the caption, to show the Assistant adapts to the field. */
const QUESTIONS = [
  ["Nurse, ICU", "A patient's oxygen drops fast. What do you check first?"],
  ["Sales lead", "A big client says your price is too high. What do you say?"],
  ["Farm manager", "Rain is late this season. How do you protect the yield?"],
];

/** Decorative practice scene for the hero: no frames, just the voice, the question and your mic. */
export function PracticeArt() {
  return (
    <div className={s.art} aria-hidden="true">
      <div className={s.phase}>
        <span className={s.live} />
        Practice session
      </div>

      <div className="tl-orb" style={{ width: 148, height: 148 }}>
        <span className="tl-ring" />
        <span className="tl-ring tl-d2" />
        <span className="tl-ring tl-d3" />
        <span className="tl-halo" />
        <span className="tl-core tl-talk">
          <span className="tl-eq" />
          <span className="tl-eq" />
          <span className="tl-eq" />
          <span className="tl-eq" />
          <span className="tl-eq" />
        </span>
      </div>

      <div className={s.captions}>
        {QUESTIONS.map(([role, q], i) => (
          <p key={role} className={s.caption} style={{ animationDelay: `${i * 4}s` }}>
            <span className={s.captionRole}>{role}</span>
            <span className={s.captionText}>&ldquo;{q}&rdquo;</span>
          </p>
        ))}
      </div>

      <div className={s.you}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
          <rect x="9" y="3" width="6" height="11" rx="3" />
          <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
        </svg>
        <span className={s.wave}>
          {Array.from({ length: 24 }, (_, i) => (
            <i key={i} style={{ animationDelay: `${(i * 0.11) % 0.9}s` }} />
          ))}
        </span>
      </div>
    </div>
  );
}
