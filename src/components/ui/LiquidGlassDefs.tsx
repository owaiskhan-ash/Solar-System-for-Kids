import { Fragment, useEffect, useMemo } from "react";
import { canRefract, LENSES, reach, refractionMap, type Lens } from "@/lib/liquid";

const ONLY = [
  "1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0",
  "0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0",
  "0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0",
];

function RefractionFilter({ lens, map }: { lens: Lens; map: string }) {
  return (
    <filter
      id={lens.id}
      filterUnits="objectBoundingBox"
      x="0%"
      y="0%"
      width="100%"
      height="100%"
      colorInterpolationFilters="sRGB"
    >
      <feImage
        href={map}
        x="0%"
        y="0%"
        width="100%"
        height="100%"
        preserveAspectRatio="none"
        result="map"
      />
      <feGaussianBlur in="SourceGraphic" stdDeviation={lens.blur} result="soft" />
      {ONLY.map((values, index) => (
        <Fragment key={values}>
          <feDisplacementMap
            in="soft"
            in2="map"
            scale={reach(lens) * 1.45 * (1 + (index - 1) * lens.split)}
            xChannelSelector="R"
            yChannelSelector="G"
          />
          <feColorMatrix values={values} result={`only${index}`} />
        </Fragment>
      ))}
      <feBlend in="only0" in2="only1" mode="screen" />
      <feBlend in2="only2" mode="screen" />
    </filter>
  );
}

/**
 * Mounts the hidden SVG Snell's Law + RGB chromatic-dispersion refraction filters
 * and sets `data-liquid="1"` on <html> on Chromium browsers.
 */
export function LiquidGlassDefs() {
  const supported = useMemo(() => canRefract(), []);
  const maps = useMemo(() => (supported ? LENSES.map((l) => refractionMap(l)) : []), [supported]);

  useEffect(() => {
    if (!supported) return;
    document.documentElement.dataset.liquid = "1";
    return () => {
      delete document.documentElement.dataset.liquid;
    };
  }, [supported]);

  if (!supported) return null;

  return (
    <svg
      aria-hidden="true"
      width="0"
      height="0"
      style={{ position: "fixed", width: 0, height: 0, pointerEvents: "none", overflow: "hidden" }}
    >
      <defs>
        {LENSES.map((lens, i) => (
          <RefractionFilter key={lens.id} lens={lens} map={maps[i]} />
        ))}
      </defs>
    </svg>
  );
}
