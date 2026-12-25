const B = ({ w, h, r = 8 }: { w: number | string; h: number; r?: number }) => <span className="tl-skel" style={{ display: "block", width: w, height: h, borderRadius: r }} />;

export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading job" style={{ maxWidth: 1180, margin: "0 auto", padding: "32px 24px 64px", width: "100%", display: "flex", flexDirection: "column", gap: 24 }}>
      <B w={220} h={14} />
      <div style={{ display: "flex", gap: 16, alignItems: "center" }}>
        <B w={56} h={56} r={12} />
        <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 10 }}>
          <B w="min(420px, 80%)" h={30} />
          <B w="min(300px, 60%)" h={16} />
        </div>
      </div>
      <div style={{ display: "flex", gap: 24, flexWrap: "wrap" }}>
        <div style={{ flex: "2 1 420px", display: "flex", flexDirection: "column", gap: 12 }}>
          {[90, 100, 95, 70, 100, 85, 60].map((w, i) => (
            <B key={i} w={w + "%"} h={14} />
          ))}
        </div>
        <div className="tl-card" style={{ flex: "1 1 280px", display: "flex", flexDirection: "column", gap: 12 }}>
          <B w="60%" h={18} />
          <B w="100%" h={44} />
          <B w="100%" h={44} />
          <B w="100%" h={44} />
        </div>
      </div>
    </div>
  );
}
