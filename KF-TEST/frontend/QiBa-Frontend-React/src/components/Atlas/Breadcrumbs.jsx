import React from "react";
import "../../css/Breadcrumbs.css";

const LABELS = {
  atlas: "Atlas",
  summary: "Summary",
  nodeDistribution: "Node Distribution",
};

const ORDER = ["atlas", "summary", "nodeDistribution"];

const Breadcrumb = ({ currentState, goTo }) => {
  const idx = Math.max(0, ORDER.indexOf(currentState));
  const parts = ORDER.slice(0, idx + 1).map((key) => ({ key, label: LABELS[key] }));

  return (
    <nav className="bc-root" aria-label="Breadcrumb">
      <ol className="bc-list">
        {parts.map((p, i) => {
          const isLast = i === parts.length - 1;
          return (
            <li key={p.key} className="bc-item">
              {!isLast ? (
                <button className="bc-link" onClick={() => goTo(p.key)}>
                  {p.label}
                </button>
              ) : (
                <span className={`bc-current ${isLast ? "is-last" : ""}`}>
                  {p.label}
                </span>
              )}
              {!isLast && <span className="bc-sep">/</span>}
            </li>
          );
        })}
      </ol>
    </nav>
  );
};

export default Breadcrumb;