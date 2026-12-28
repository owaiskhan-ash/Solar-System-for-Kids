import { useEffect, useRef } from "react";
import { flareState } from "@/lib/clock";
import { useStore } from "@/store";

interface Ghost {
  t: number; // position along sun→center axis (1 = center, 2 = mirrored)
  size: number;
  color: string;
  ring?: boolean;
  alpha: number;
}

const GHOSTS: Ghost[] = [
  { t: 0.35, size: 70, color: "rgba(120,200,255,1)", alpha: 0.22 },
  { t: 0.6, size: 30, color: "rgba(255,200,120,1)", alpha: 0.3 },
  { t: 0.85, size: 120, color: "rgba(140,255,200,1)", alpha: 0.1, ring: true },
  { t: 1.15, size: 46, color: "rgba(255,120,200,1)", alpha: 0.18 },
  { t: 1.45, size: 190, color: "rgba(120,160,255,1)", alpha: 0.09, ring: true },
  { t: 1.7, size: 24, color: "rgba(255,240,200,1)", alpha: 0.35 },
  { t: 2.0, size: 300, color: "rgba(255,160,90,1)", alpha: 0.07, ring: true },
  { t: -0.25, size: 40, color: "rgba(255,220,160,1)", alpha: 0.18 },
];

/** CSS lens flare composited over the WebGL canvas, driven by the FlareTracker. */
export function LensFlare() {
  const rootRef = useRef<HTMLDivElement>(null);
  const coreRef = useRef<HTMLDivElement>(null);
  const streakRef = useRef<HTMLDivElement>(null);
  const ghostRefs = useRef<(HTMLDivElement | null)[]>([]);
  const showFlare = useStore((s) => s.showFlare);
  const smooth = useRef(0);

  useEffect(() => {
    let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const root = rootRef.current;
      if (!root) return;
      const target = flareState.visible ? flareState.intensity : 0;
      smooth.current += (target - smooth.current) * 0.12;
      const I = smooth.current;
      if (I < 0.01) {
        root.style.opacity = "0";
        return;
      }
      root.style.opacity = String(I);
      const w = window.innerWidth;
      const h = window.innerHeight;
      const sx = flareState.x * w;
      const sy = flareState.y * h;
      const cx = w / 2;
      const cy = h / 2;
      const dx = cx - sx;
      const dy = cy - sy;
      const bias = flareState.centerBias;

      if (coreRef.current) {
        const s = 1 + bias * 0.6;
        coreRef.current.style.transform = `translate(${sx}px, ${sy}px) translate(-50%, -50%) scale(${s})`;
      }
      if (streakRef.current) {
        streakRef.current.style.transform = `translate(${sx}px, ${sy}px) translate(-50%, -50%) scaleX(${0.8 + bias * 0.8})`;
        streakRef.current.style.opacity = String(0.45 + bias * 0.45);
      }
      GHOSTS.forEach((g, i) => {
        const el = ghostRefs.current[i];
        if (!el) return;
        const gx = sx + dx * g.t;
        const gy = sy + dy * g.t;
        el.style.transform = `translate(${gx}px, ${gy}px) translate(-50%, -50%)`;
        el.style.opacity = String(g.alpha * (0.4 + bias * 0.9));
      });
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  if (!showFlare) return null;

  return (
    <div ref={rootRef} className="pointer-events-none fixed inset-0 z-[3] overflow-hidden mix-blend-screen" style={{ opacity: 0 }}>
      {/* anamorphic streak */}
      <div
        ref={streakRef}
        className="absolute left-0 top-0 h-[3px] w-[140vw]"
        style={{
          background:
            "linear-gradient(90deg, rgba(90,140,255,0) 0%, rgba(120,170,255,0.5) 30%, rgba(220,235,255,1) 50%, rgba(120,170,255,0.5) 70%, rgba(90,140,255,0) 100%)",
          filter: "blur(1.2px)",
        }}
      />
      {/* core glow */}
      <div
        ref={coreRef}
        className="absolute left-0 top-0 h-[420px] w-[420px] rounded-full"
        style={{
          background:
            "radial-gradient(circle, rgba(255,250,235,0.9) 0%, rgba(255,210,150,0.45) 10%, rgba(255,160,80,0.14) 30%, rgba(255,120,60,0) 65%)",
        }}
      />
      {GHOSTS.map((g, i) => (
        <div
          key={i}
          ref={(el) => {
            ghostRefs.current[i] = el;
          }}
          className="absolute left-0 top-0 rounded-full"
          style={{
            width: g.size,
            height: g.size,
            background: g.ring
              ? `radial-gradient(circle, rgba(0,0,0,0) 55%, ${g.color} 72%, rgba(0,0,0,0) 85%)`
              : `radial-gradient(circle, ${g.color} 0%, ${g.color.replace("1)", "0.4)")} 45%, rgba(0,0,0,0) 72%)`,
            filter: "blur(0.6px)",
          }}
        />
      ))}
    </div>
  );
}
