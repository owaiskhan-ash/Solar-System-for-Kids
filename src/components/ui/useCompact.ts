import { useEffect, useState } from "react";

const compact = matchMedia("(max-width: 1023px), (max-height: 580px)");
export function useCompact() {
  const [active, setActive] = useState(compact.matches);
  useEffect(() => {
    const update = () => setActive(compact.matches);
    compact.addEventListener("change", update);
    return () => compact.removeEventListener("change", update);
  }, []);
  // iOS overlays the keyboard instead of resizing the layout viewport.
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!active || !viewport) return;
    const style = document.documentElement.style;
    const sync = () => {
      style.setProperty("--hud-height", viewport.height + "px");
      style.setProperty("--hud-offset", viewport.offsetTop + "px");
    };
    sync();
    viewport.addEventListener("resize", sync);
    viewport.addEventListener("scroll", sync);
    return () => {
      viewport.removeEventListener("resize", sync);
      viewport.removeEventListener("scroll", sync);
      style.removeProperty("--hud-height");
      style.removeProperty("--hud-offset");
    };
  }, [active]);
  return active;
}
