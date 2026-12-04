import { useEffect, useMemo, useState } from "react";

// The breakpoints below (576/768/992/1200/1400) assume a 16px root
// font-size — the browser/Bootstrap default. Kept as a named constant
// so the normalization math is self-explanatory below.
const BASE_ROOT_FONT_PX = 16;

function getRootFontSizePx() {
  if (typeof window === "undefined") return BASE_ROOT_FONT_PX;
  const parsed = parseFloat(getComputedStyle(document.documentElement).fontSize);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : BASE_ROOT_FONT_PX;
}


export function useBalancedColumns(count, maxPerRow = 6) {
  const [viewport, setViewport] = useState(() => ({
    width: typeof window !== "undefined" ? window.innerWidth : 1280,
    rootFontPx: getRootFontSizePx(),
  }));

  useEffect(() => {
    function onResize() {
      setViewport({ width: window.innerWidth, rootFontPx: getRootFontSizePx() });
    }
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  return useMemo(() => {
    if (count <= 0) return 1;

    const effectiveWidth = viewport.width * (BASE_ROOT_FONT_PX / viewport.rootFontPx);

    const widthCap =
      effectiveWidth >= 1400
        ? Math.min(maxPerRow, 6)
        : effectiveWidth >= 1200
        ? Math.min(maxPerRow, 5)
        : effectiveWidth >= 992
        ? Math.min(maxPerRow, 4)
        : effectiveWidth >= 768
        ? Math.min(maxPerRow, 3)
        : effectiveWidth >= 576
        ? Math.min(maxPerRow, 2)
        : 1;

    const rows = Math.ceil(count / widthCap);
    return Math.ceil(count / rows);
  }, [count, maxPerRow, viewport]);
}