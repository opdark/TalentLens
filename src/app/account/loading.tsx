const B = ({ w, h, r = 8 }: { w: number | string; h: number; r?: number }) => <span className="tl-skel" style={{ display: "block", width: w, height: h, borderRadius: r }} />;

export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading your account" style={{ maxWidth: 1180, margin: "0 auto", padding: "32px 24px 64px", width: "100%", display: "flex", flexDirection: "column", gap: 20 }}>
      <B w={240} h={30} />
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {[110, 90, 70, 80, 80].map((w, i) => (
          <B key={i} w={w} h={36} />
        ))}
      </div>
      <div className="tl-card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} style={{ display: "flex", gap: 16 }}>
            <B w="35%" h={16} />
            <B w="20%" h={16} />
            <B w="15%" h={16} />
          </div>
        ))}
      </div>
    </div>
  );
}
