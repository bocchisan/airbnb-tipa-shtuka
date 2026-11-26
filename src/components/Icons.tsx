type P = { size?: number; className?: string };
const base = (size = 22) => ({
  width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor",
  strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true,
});

export const Back = ({ size, className }: P) => (
  <svg {...base(size)} className={`flip ${className ?? ""}`}><path d="M15 5l-7 7 7 7" /></svg>
);
export const Chevron = ({ size = 18 }: P) => (
  <svg {...base(size)} className="flip chev"><path d="M9 5l7 7-7 7" /></svg>
);
export const Search = ({ size = 20 }: P) => (
  <svg {...base(size)}><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
);
export const Check = ({ size = 20, color = "#0F5C4C" }: P & { color?: string }) => (
  <svg {...base(size)} stroke={color} strokeWidth={2.5}><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
);
export const Share = ({ size = 20 }: P) => (
  <svg {...base(size)}><path d="M12 15V4" /><path d="M8 8l4-4 4 4" /><path d="M5 13v6h14v-6" /></svg>
);
export const Camera = ({ size = 32 }: P) => (
  <svg {...base(size)} strokeWidth={1.8}><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg>
);
export const Plus = ({ size = 30 }: P) => (
  <svg {...base(size)}><path d="M12 5v14M5 12h14" /></svg>
);
export const Receipt = ({ size = 22 }: P) => (
  <svg {...base(size)}><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" /><path d="M9 8h6M9 12h6" /></svg>
);
export const Chart = ({ size = 22 }: P) => (
  <svg {...base(size)}><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></svg>
);
export const User = ({ size = 22 }: P) => (
  <svg {...base(size)}><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></svg>
);
