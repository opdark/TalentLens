import { Reveal } from "./Reveal";
import s from "./story.module.css";

/**
 * What a practice can include. Deliberately generic: each employer designs the parts per job,
 * so the public page never shows a job's phases, counts or durations.
 */
export function FormatsInfographic({ pause }: { pause: number }) {
  return (
    <section className={s.section} aria-labelledby="formats">
      <div className={s.head}>
        <p className={s.eyebrow}>Inside a practice</p>
        <h2 id="formats" className={s.h2}>
          Three ways the Assistant asks.
        </h2>
        <p className={s.sub}>Each role mixes them in its own way.</p>
      </div>

      <ul className={s.formats}>
        <li>
          <svg className={s.fArt} viewBox="0 0 160 96" aria-hidden="true">
            <rect x="8" y="14" width="96" height="30" rx="12" className={s.fA} />
            <rect x="20" y="25" width="60" height="4" rx="2" className={s.fOnA} />
            <rect x="20" y="33" width="40" height="4" rx="2" className={s.fOnA} />
            <rect x="56" y="52" width="96" height="30" rx="12" className={s.fSoft} />
            <rect x="68" y="63" width="64" height="4" rx="2" className={s.fLine} />
            <rect x="68" y="71" width="44" height="4" rx="2" className={s.fLine} />
          </svg>
          <p className={s.fTitle}>Conversation</p>
          <p className={s.fText}>Talk it through, with follow-ups.</p>
        </li>
        <li>
          <svg className={s.fArt} viewBox="0 0 160 96" aria-hidden="true">
            {[16, 40, 64].map((y, i) => (
              <g key={y}>
                <rect x="24" y={y} width="112" height="18" rx="9" className={i === 1 ? s.fPick : s.fSoft} />
                <circle cx="36" cy={y + 9} r="4" className={i === 1 ? s.fOnA : s.fLine} />
                <rect x="48" y={y + 7} width={i === 1 ? 56 : 44} height="4" rx="2" className={i === 1 ? s.fOnA : s.fLine} />
              </g>
            ))}
            <path d="M140 30c6 6 6 18 0 24M146 24c10 10 10 26 0 36" className={s.fWave} />
          </svg>
          <p className={s.fTitle}>Multiple choice</p>
          <p className={s.fText}>Read aloud. Say or tap your answer.</p>
        </li>
        <li>
          <svg className={s.fArt} viewBox="0 0 160 96" aria-hidden="true">
            <rect x="24" y="10" width="112" height="64" rx="10" className={s.fSoft} />
            <circle cx="80" cy="42" r="14" className={s.fA} />
            <path d="M76 35l10 7-10 7z" className={s.fOnAFill} />
            <rect x="36" y="82" width="88" height="4" rx="2" className={s.fLine} />
          </svg>
          <p className={s.fTitle}>Scenario</p>
          <p className={s.fText}>Watch a real situation, then say what you would do.</p>
        </li>
      </ul>

      <ul className={s.rules}>
        <li>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <rect x="5" y="11" width="14" height="10" rx="2" />
            <path d="M8 11V8a4 4 0 0 1 8 0v3" />
          </svg>
          Parts lock when done
        </li>
        <li>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <circle cx="12" cy="13" r="8" />
            <path d="M12 9v4l2 2M9 2h6" />
          </svg>
          {pause} s break between parts
        </li>
        <li>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
          </svg>
          Feedback at the end
        </li>
      </ul>
    </section>
  );
}

/** 2. Example feedback: score ring, per-phase bars, a quoted piece of evidence and a tip. Clearly an example. */
const EXAMPLE = {
  score: 72,
  band: "Good",
  rows: [
    ["Background", 84, "Strong"],
    ["Role depth", 68, "Good"],
    ["Knowledge check", 80, "Strong"],
    ["Video scenario", 58, "Partial"],
  ] as const,
};

export function FeedbackInfographic() {
  const r = 52;
  const c = 2 * Math.PI * r;
  return (
    <section className={s.section} aria-labelledby="back">
      <div className={s.split}>
        <div className={s.head}>
          <p className={s.eyebrow}>What you get back</p>
          <h2 id="back" className={s.h2}>
            Feedback you can act on, part by part.
          </h2>
          <p className={s.sub}>Every score comes with what you said and one thing to do better next time. Only you see your practice results.</p>
          <ul className={s.ticks}>
            <li>A score and band for each part</li>
            <li>Quotes from your own answers as evidence</li>
            <li>One clear tip per part</li>
          </ul>
        </div>

        <Reveal>
          <figure className={s.report} aria-label="Example feedback">
            <div className={s.reportHead}>
              <span className={s.reportTitle}>Practice feedback</span>
              <span className={s.exampleTag}>Example</span>
            </div>
            <div className={s.reportTop}>
              <svg className={s.ring} width="128" height="128" viewBox="0 0 128 128" aria-hidden="true">
                <circle cx="64" cy="64" r={r} fill="none" stroke="var(--soft-2)" strokeWidth="10" />
                <circle
                  className={s.ringArc}
                  cx="64"
                  cy="64"
                  r={r}
                  fill="none"
                  stroke="var(--accent)"
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={c}
                  strokeDashoffset={c * (1 - EXAMPLE.score / 100)}
                  style={{ ["--c" as string]: c }}
                  transform="rotate(-90 64 64)"
                />
                <text x="64" y="62" textAnchor="middle" className={s.ringNum}>
                  {EXAMPLE.score}
                </text>
                <text x="64" y="82" textAnchor="middle" className={s.ringBand}>
                  {EXAMPLE.band}
                </text>
              </svg>
              <div className={s.bars}>
                {EXAMPLE.rows.map(([name, v, b], i) => (
                  <div key={name} className={s.barRow}>
                    <div className={s.barLabel}>
                      <span>{name}</span>
                      <span className={s.barVal}>
                        {v} · {b}
                      </span>
                    </div>
                    <span className={s.barTrack}>
                      <span className={`${s.barFill} ${v >= 80 ? s.fStrong : v >= 65 ? s.fGood : s.fPartial}`} style={{ width: `${v}%`, animationDelay: `${i * 90}ms` }} />
                    </span>
                  </div>
                ))}
              </div>
            </div>
            <blockquote className={s.quote}>
              <span className={s.quoteLabel}>Evidence · Video scenario</span>
              &ldquo;I would call the supplier first, then tell the client the new date.&rdquo;
            </blockquote>
            <p className={s.tipLine}>
              <span className={s.tipIcon} aria-hidden="true">
                ↗
              </span>
              Say what you would do if the supplier can&apos;t deliver. Give a backup plan.
            </p>
          </figure>
        </Reveal>
      </div>
    </section>
  );
}

/** 3. Points: what the welcome points buy, as one segmented bar. */
export function PointsInfographic({
  free,
  practice,
  outside,
  cv,
  attempts,
  cooldown,
}: {
  free: number;
  practice: number;
  outside: number;
  cv: number;
  attempts: number;
  cooldown: number;
}) {
  const practices = Math.floor(free / practice);
  const left = free - practices * practice;
  const checks = cv > 0 ? Math.floor(left / cv) : 0;
  const parts = [
    ...Array.from({ length: practices }, (_, i) => ({ k: `p${i}`, v: practice, cls: s.pPractice, label: "Practice" })),
    ...Array.from({ length: checks }, (_, i) => ({ k: `c${i}`, v: cv, cls: s.pCv, label: "CV" })),
  ];
  const rest = free - parts.reduce((a, p) => a + p.v, 0);
  return (
    <section className={s.section} aria-labelledby="points">
      <div className={s.head}>
        <p className={s.eyebrow}>Points, simply</p>
        <h2 id="points" className={s.h2}>
          {free} free points when you join.
        </h2>
        <p className={s.sub}>
          That covers {practices} practice{practices === 1 ? "" : "s"}
          {checks ? ` and ${checks} CV check${checks === 1 ? "" : "s"}` : ""}. Verify your email and phone to get them. Top up any time.
        </p>
      </div>
      <Reveal>
        <div
          className={s.pointsBar}
          role="img"
          aria-label={`${free} points: ${practices} practice at ${practice} points${checks ? `, ${checks} CV checks at ${cv} points each` : ""}`}
        >
          {parts.map((p) => (
            <span key={p.k} className={`${s.pSeg} ${p.cls}`} style={{ flexGrow: p.v }}>
              <span className={s.pLabel}>{p.label}</span>
              <span className={s.pVal}>{p.v}</span>
            </span>
          ))}
          {rest > 0 ? <span className={`${s.pSeg} ${s.pRest}`} style={{ flexGrow: rest }} /> : null}
        </div>
      </Reveal>
      <dl className={s.facts}>
        <div>
          <dt>{practice} pts</dt>
          <dd>per practice, {outside} for jobs from elsewhere</dd>
        </div>
        <div>
          <dt>{cv} pts</dt>
          <dd>per CV check</dd>
        </div>
        <div>
          <dt>Free</dt>
          <dd>practice when you&apos;ve applied and the employer covers it</dd>
        </div>
        <div>
          <dt>
            {attempts} {attempts === 1 ? "try" : "tries"}
          </dt>
          <dd>per role, {cooldown} hours apart</dd>
        </div>
      </dl>
    </section>
  );
}

/** 4. How the Assistant behaves. */
const PROMISES = [
  ["Never interrupts", "It waits until you finish. Your mic stays on.", "M12 3v9m0 0a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v3a3 3 0 0 0 3 3zm-7 0a7 7 0 0 0 14 0M12 19v2"],
  ["One question at a time", "Short and clear. Two or three sentences at most.", "M9 9a3 3 0 1 1 4 2.8c-.6.3-1 .9-1 1.6V14m0 4h.01"],
  ["Knows your field", "Questions fit the job, from nursing to sales to farming.", "M4 19V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v14l-4-2-4 2-4-2-4 2z"],
  ["Type if you prefer", "Answer out loud or type. Both count the same.", "M4 7h16M4 12h16M4 17h10"],
];

export function AssistantPromises() {
  return (
    <section className={s.section} aria-labelledby="how">
      <div className={s.head}>
        <p className={s.eyebrow}>How the Assistant behaves</p>
        <h2 id="how" className={s.h2}>
          Calm, fair and to the point.
        </h2>
      </div>
      <ul className={s.promises}>
        {PROMISES.map(([t, d, path]) => (
          <li key={t}>
            <span className={s.pIcon} aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d={path} />
              </svg>
            </span>
            <p className={s.pTitle}>{t}</p>
            <p className={s.pText}>{d}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
