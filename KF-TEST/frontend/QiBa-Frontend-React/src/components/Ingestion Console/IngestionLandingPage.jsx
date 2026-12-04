import React, { useEffect, useRef, useState } from "react";
import "./KnowledgeFabricFlow.css";

const Box = ({ label, variant = "primary" }) => (
    <div
        className={`flow-box ${variant}`}
        style={{

            height: '15vh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontWeight: 600,
            lineHeight: '1.25em',
            fontSize: '1.6rem',
            textAlign: 'center',
            borderRadius: '12px',
            padding: '16px',
            boxShadow: '0px 2px 8px rgba(154, 174, 209, 0.27)',
            paddingLeft: '10px',
        }}
    >
        <span
            style={{
                paddingLeft: '10px',
                display: 'inline-block',
            }}
        >
            {label}
        </span>
    </div>

);

const Arrow = () => (
    <svg className="arrow" width="40" height="16" viewBox="0 0 40 16">
        <line x1="0" y1="8" x2="34" y2="8" stroke="#B0B0B0" strokeWidth="2" />
        <polygon points="34,4 40,8 34,12" fill="#B0B0B0" />
    </svg>
);

export default function IngestionLandingPage() {
    const containerRef = useRef(null);
    const contentRef = useRef(null);
    const [scale, setScale] = useState(1);

    useEffect(() => {
        const resize = () => {
            if (!containerRef.current || !contentRef.current) return;

            const containerWidth = containerRef.current.offsetWidth;
            const contentWidth = contentRef.current.scrollWidth;

            const newScale =
                contentWidth > containerWidth
                    ? containerWidth / contentWidth
                    : 1;

            setScale(newScale);
        };

        resize();
        window.addEventListener("resize", resize);
        return () => window.removeEventListener("resize", resize);
    }, []);

    return (
        <div className="flow-outer" ref={containerRef}>
            <div
                className="flow-inner"
                ref={contentRef}
                style={{ transform: `scale(${scale})` }}
            >
                <Box label="Load Sources" />
                <Arrow />
                <Box label="Structural Parsing" />
                <Arrow />
                <Box label="Semantic Enrichment" variant="secondary" />
                <Arrow />
                <Box label="Security Gating (PII)" variant="secondary" />
                <Arrow />
                <div className="split-arrows">
                    <svg width="40" height="80">
                        <line x1="0" y1="40" x2="40" y2="20" stroke="#B0B0B0" strokeWidth="2" />
                        <line x1="0" y1="40" x2="40" y2="60" stroke="#B0B0B0" strokeWidth="2" />
                        <polygon points="36,16 40,20 36,24" fill="#B0B0B0" />
                        <polygon points="36,56 40,60 36,64" fill="#B0B0B0" />
                    </svg>
                </div>

                <div className="parallel-wrapper">
                    <Box label="Semantic Store (parallel)" variant="outline-blue" />
                    <Box label="Graph Store (parallel)" variant="outline-pink" />
                </div>

                <div className="converge-arrows">
                    <svg width="40" height="80">
                        <line x1="0" y1="20" x2="40" y2="40" stroke="#B0B0B0" strokeWidth="2" />
                        <line x1="0" y1="60" x2="40" y2="40" stroke="#B0B0B0" strokeWidth="2" />
                        <polygon points="36,36 40,40 36,44" fill="#B0B0B0" />
                    </svg>
                </div>

                <Box label="Knowledge Fabric Report" variant="secondary" />
            </div>
        </div>
    );
}
