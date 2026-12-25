const B = ({ w, h, r = 8 }: { w: number | string; h: number; r?: number }) => <span className="tl-skel" style={{ display: "block", width: w, height: h, borderRadius: r }} />;

export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading jobs" style={{ maxWidth: 1180, margin: "0 auto", padding: "40px 24px 64px", width: "100%", display: "flex", flexDirection: "column", gap: 20 }}>
      <B w="min(520px, 90%)" h={44} />
      <B w="min(380px, 70%)" h={18} />
      <B w="100%" h={56} r={12} />
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <B w={200} h={40} />
        <B w={120} h={40} />
        <B w={120} h={40} />
      </div>
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="tl-card" style={{ display: "flex", gap: 16, alignItems: "flex-start" }}>
          <B w={44} h={44} r={10} />
          <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 10 }}>
            <B w="45%" h={18} />
            <B w="30%" h={14} />
            <B w="80%" h={14} />
          </div>
        </div>
      ))}
    </div>
  );
}
