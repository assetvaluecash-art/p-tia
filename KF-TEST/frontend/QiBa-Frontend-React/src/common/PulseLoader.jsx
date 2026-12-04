
import { useEffect, useState, useRef } from "react";
/**
 * PulseLoader — animated waiting indicator for the Pulse platform.
 *
 * Props:
 *   size       — "sm" | "md" | "lg"  (default "md")
 *   label      — string shown below the icon (default "Pulse is thinking…")
 *   showLabel  — boolean (default true)
 */
const SIZES = {
    sm: { width: 48, height: 24, stroke: 2, fontSize: 11 },
    md: { width: 80, height: 40, stroke: 2.5, fontSize: 13 },
    lg: { width: 120, height: 60, stroke: 3, fontSize: 15 },
};
// The ECG-style waveform path (normalised to a 1×0.5 viewBox ratio,
// scaled per size). One "beat" cycle drawn left → right.
function buildPath(w, h) {
    const p = h * 0.5;          // vertical mid
    const a = h * 0.42;         // spike amplitude
    const bw = w * 0.22;         // beat width
    const ox = w * 0.08;         // where the beat starts
    return [
        `M 0 ${p}`,
        `L ${ox} ${p}`,
        `L ${ox + bw * 0.18} ${p - a * 0.18}`,
        `L ${ox + bw * 0.32} ${p + a * 0.55}`,
        `L ${ox + bw * 0.48} ${p - a}`,
        `L ${ox + bw * 0.62} ${p + a * 0.72}`,
        `L ${ox + bw * 0.78} ${p - a * 0.12}`,
        `L ${ox + bw} ${p}`,
        `L ${w} ${p}`,
    ].join(" ");
}
// Dot that travels along the path to mark the "live" point
function TravelingDot({ w, h, duration = 1400 }) {
    const pathRef = useRef(null);
    const dotRef = useRef(null);
    const path = buildPath(w, h);
    useEffect(() => {
        let raf;
        let start;
        const animate = (timestamp) => {
            if (!start) {
                start = timestamp;
            }
            const elapsed =
                (timestamp - start) % duration;
            const progress =
                elapsed / duration;
            if (
                pathRef.current &&
                dotRef.current
            ) {
                const totalLength =
                    pathRef.current.getTotalLength();
                const point =
                    pathRef.current.getPointAtLength(
                        totalLength * progress
                    );
                dotRef.current.setAttribute(
                    "cx",
                    point.x
                );
                dotRef.current.setAttribute(
                    "cy",
                    point.y
                );
            }
            raf = requestAnimationFrame(animate);
        };
        raf = requestAnimationFrame(animate);
        return () =>
            cancelAnimationFrame(raf);
    }, [duration]);
    return (
        <>
            <path
                ref={pathRef}
                d={path}
                fill="none"
                stroke="transparent"
            />
            <circle
                ref={dotRef}
                r={Math.max(3, h * 0.07)}
                fill="#a855f7"
                style={{
                    filter:
                        "drop-shadow(0 0 8px #a855f7)",
                }}
            />
        </>
    );
}
export default function PulseLoader({
    size = "md",
    label = "Pulse is thinking…",
    showLabel = true,
}) {
    const { width: w, height: h, stroke, fontSize } = SIZES[size];
    const path = buildPath(w, h);
    // Animated dash offset — the line "draws" itself left to right, then loops
    const dashId = `pulse-dash-${size}`;
    return (
        <div
            role="status"
            aria-label={label}
            style={{
                display: "inline-flex",
                flexDirection: "column",
                alignItems: "center",
                gap: "10px",
                userSelect: "none",
            }}
        >
            {/* SVG waveform */}
            <svg
                width={w}
                height={h}
                viewBox={`0 0 ${w} ${h}`}
                overflow="visible"
                style={{ display: "block" }}
            >
                <defs>
                    {/* Gradient: fades left → opaque purple */}
                    <linearGradient id={`${dashId}-grad`} x1="0" x2="1" y1="0" y2="0">
                        <stop offset="0%" stopColor="#7c3aed" stopOpacity="0" />
                        <stop offset="40%" stopColor="#9333ea" stopOpacity="0.6" />
                        <stop offset="100%" stopColor="#a855f7" stopOpacity="1" />
                    </linearGradient>
                    {/* Glow filter */}
                    <filter id={`${dashId}-glow`} x="-20%" y="-60%" width="140%" height="220%">
                        <feGaussianBlur stdDeviation="2.5" result="blur" />
                        <feMerge>
                            <feMergeNode in="blur" />
                            <feMergeNode in="SourceGraphic" />
                        </feMerge>
                    </filter>
                </defs>
                {/* Ghost / faded base line */}
                <path
                    d={path}
                    fill="none"
                    stroke="#7c3aed"
                    strokeWidth={stroke}
                    strokeOpacity="0.18"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                />
                {/* Animated drawing line */}
                <path
                    d={path}
                    fill="none"
                    stroke={`url(#${dashId}-grad)`}
                    strokeWidth={stroke}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    filter={`url(#${dashId}-glow)`}
                    style={{
                        strokeDasharray: w * 1.5,
                        strokeDashoffset: w * 1.5,
                        animation: `pulse-draw 1.4s cubic-bezier(0.4,0,0.2,1) infinite`,
                    }}
                />
                {/* Live traveling dot */}
                <TravelingDot w={w} h={h} duration={1400} />
                <style>{`
          @keyframes pulse-draw {
            0%   { stroke-dashoffset: ${w * 1.5}; }
            60%  { stroke-dashoffset: 0; }
            100% { stroke-dashoffset: ${-w * 1.5}; }
          }
        `}</style>
            </svg>
            {/* Optional label */}
            {showLabel && (
                <span
                    style={{
                        fontSize: `${fontSize}px`,
                        color: "#a855f7",
                        fontFamily: "system-ui, -apple-system, sans-serif",
                        fontWeight: 500,
                        letterSpacing: "0.03em",
                        opacity: 0.85,
                        animation: "pulse-fade 1.4s ease-in-out infinite",
                    }}
                >
                    {label}
                </span>
            )}
            <style>{`
        @keyframes pulse-fade {
          0%, 100% { opacity: 0.5; }
          50%       { opacity: 1; }
        }
      `}</style>
        </div>
    );
}
