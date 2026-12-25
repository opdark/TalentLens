import { BAND_RING, type Band } from "@/lib/candidate/format";

/** Fit score ring from the CvFit design. */
export function ScoreRing({ score, band, size = 140, label = "Fit score" }: { score: number; band: Band; size?: number; label?: string }) {
  const [track, ink] = BAND_RING[band];
  const r = 58;
  const c = 2 * Math.PI * r;
  const dash = Math.max(0, Math.min(100, score)) / 100 * c;
  return (
    <svg width={size} height={size} viewBox="0 0 140 140" role="img" aria-label={`${label} ${score} out of 100`} style={{ flex: "none" }}>
      <circle cx="70" cy="70" r={r} fill="none" strokeWidth="14" style={{ stroke: track }} />
      <circle cx="70" cy="70" r={r} fill="none" strokeWidth="14" style={{ stroke: ink }} strokeLinecap="round" strokeDasharray={`${dash} ${c}`} transform="rotate(-90 70 70)" />
      <text x="70" y="74" textAnchor="middle" fontFamily="inherit" fontSize="36" fontWeight="700" fill="currentColor">
        {score}
      </text>
      <text x="70" y="96" textAnchor="middle" fontFamily="inherit" fontSize="13" style={{ fill: "var(--muted)" }}>
        out of 100
      </text>
    </svg>
  );
}
