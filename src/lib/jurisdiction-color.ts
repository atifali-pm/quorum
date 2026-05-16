// Stable color for a jurisdiction string. Same input always returns the same
// palette entry so the graph stays visually consistent across renders.

const PALETTE = [
  { fill: "#ecfdf5", border: "#10b981", text: "#065f46" }, // emerald
  { fill: "#eff6ff", border: "#3b82f6", text: "#1e3a8a" }, // blue
  { fill: "#fef3c7", border: "#d97706", text: "#92400e" }, // amber
  { fill: "#fce7f3", border: "#db2777", text: "#831843" }, // pink
  { fill: "#ede9fe", border: "#7c3aed", text: "#4c1d95" }, // violet
  { fill: "#fee2e2", border: "#dc2626", text: "#7f1d1d" }, // red
  { fill: "#cffafe", border: "#0891b2", text: "#164e63" }, // cyan
  { fill: "#f1f5f9", border: "#475569", text: "#0f172a" }, // slate
];

export function jurisdictionColor(jurisdiction: string) {
  let hash = 0;
  for (let i = 0; i < jurisdiction.length; i++) {
    hash = (hash * 31 + jurisdiction.charCodeAt(i)) | 0;
  }
  const idx = Math.abs(hash) % PALETTE.length;
  return PALETTE[idx]!;
}
