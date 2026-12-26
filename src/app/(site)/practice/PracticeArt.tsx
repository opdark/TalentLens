import s from "./practice.module.css";

/** Questions from different sectors cycle in the caption, to show the interviewer adapts to the field. */
const QUESTIONS = [
  ["Nurse, ICU", "A patient's oxygen drops fast. What do you check first?"],
  ["Sales lead", "A big client says your price is too high. What do you say?"],
  ["Farm manager", "Rain is late this season. How do you protect the yield?"],
];

/** Decorative mock interview scene for the Practice hero. */
export function PracticeArt() {
  return (
    <div className={s.art} aria-hidden="true">
      <div className={s.room}>
        <div className={s.roomTop}>
          <span className={s.phase}>
            <span className={s.dots}>
              <i className={s.dotDone} />
              <i className={s.dotNow} />
              <i />
              <i />
            </span>
            Phase 2 of 4
          </span>
          <span className={s.timer}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
              <circle cx="12" cy="13" r="8" />
              <path d="M12 9v4l2 2M9 2h6" />
            </svg>
            04:12
          </span>
        </div>

        <div className="tl-orb" style={{ width: 132, height: 132, margin: "8px auto 0" }}>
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
        <p className={s.speaker}>
          <span className="tl-mini">
            <span />
            <span />
            <span />
          </span>
          Assistant speaking
        </p>

        <div className={s.captions}>
          {QUESTIONS.map(([role, q], i) => (
            <div key={role} className={s.caption} style={{ animationDelay: `${i * 4}s` }}>
              <span className={s.captionRole}>{role}</span>
              <span className={s.captionText}>{q}</span>
            </div>
          ))}
        </div>

        <div className={s.you}>
          <span className={`${s.mic} tl-breathe`}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <rect x="9" y="3" width="6" height="11" rx="3" />
              <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
            </svg>
          </span>
          <span className={s.wave}>
            {Array.from({ length: 18 }, (_, i) => (
              <i key={i} style={{ animationDelay: `${(i * 0.11) % 0.9}s` }} />
            ))}
          </span>
          <span className={s.youLabel}>Mic on</span>
        </div>
      </div>

      <div className={`${s.float} ${s.floatFeedback}`}>
        <p className={s.floatTitle}>Feedback</p>
        <p className={s.floatRow}>
          <span className={s.ok}>✓</span> Clear first step
        </p>
        <p className={s.floatRow}>
          <span className={s.tip}>↗</span> Add a result you measured
        </p>
      </div>
      <div className={`${s.float} ${s.floatTip}`}>
        <span className={s.okDot} />
        Short answers. One question at a time.
      </div>
    </div>
  );
}
