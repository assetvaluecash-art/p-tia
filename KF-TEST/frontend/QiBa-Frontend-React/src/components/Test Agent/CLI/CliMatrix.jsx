import React from "react";
import { Typography } from "@mui/material";
import { ScanSearch, TrendingUp, Clock, ListChecks, TriangleAlert, ShieldAlert,ChartNoAxesCombinedIcon } from "lucide-react";
import { useBalancedColumns } from "./CliUtils";

const CARD_STYLES = [
  { icon: ScanSearch, bg: "#eaf4fa", fg: "#005188" },
  { icon: ChartNoAxesCombinedIcon, bg: "#eefbfa", fg: "#32beaf" },
  { icon: TriangleAlert, bg: "#fff4e9", fg: "#f79646" },
  { icon: ShieldAlert, bg: "#fff1f7", fg: "#f8207a" },
  { icon: Clock, bg: "#faf9ff", fg: "#7a6ff0" },
  { icon: ListChecks, bg: "#eaf4fa", fg: "#005188" },
];

const ACCENT_DESC_IDS = new Set(["success_rate", "average_coverage", "high_risk"]);

const CARD_ID_HINTS = {
  total_runs: 0,
  analyses_executed: 0,
  success_rate: 1,
  average_coverage: 1,
  avg_processing_time_minutes: 2,
  coverage_gaps: 2,
  test_cases_generated: 3,
  high_risk: 3,
};

const DIVIDER = "1px solid #e5e5e3";
const NEUTRAL_DESC = "#888888";

function styleFor(id, index) {
  const i = CARD_ID_HINTS[id] !== undefined ? CARD_ID_HINTS[id] : index % CARD_STYLES.length;
  return CARD_STYLES[i % CARD_STYLES.length];
}

export function CliMatrixCard({
  metric,
  index = 0,
  borderTop = false,
  borderRight = false,
  borderBottom = false,
  borderLeft = false,
  borderRadius,
  bordered = false,
}) {
  const style = styleFor(metric.id, index);
  const Icon = style.icon;
  const accentDesc = ACCENT_DESC_IDS.has(metric.id);

  return (
    <div
      className={`cliagent-matrix-card cliagent-min-w-0${bordered ? " bordered" : ""}`}
      style={
        bordered
          ? undefined
          : {
              borderTop: borderTop ? DIVIDER : "none",
              borderRight: borderRight ? DIVIDER : "none",
              borderBottom: borderBottom ? DIVIDER : "none",
              borderLeft: borderLeft ? DIVIDER : "none",
              borderRadius,
            }
      }
    >
      <div className="d-flex align-items-center justify-content-between gap-2">
        <span className="cliagent-metric-label text-truncate">{metric.label}</span>
        <span className="cliagent-metric-icon" style={{ background: style.bg, color: style.fg }}>
          <Icon size={16} aria-hidden="true" />
        </span>
      </div>

      <div className="cliagent-metric-value text-truncate">{metric.value}</div>

      {metric.desc ? (
        <div className="cliagent-metric-desc text-truncate" style={{ color: accentDesc ? style.fg : NEUTRAL_DESC }}>
          {metric.desc}
        </div>
      ) : null}
    </div>
  );
}

export default function CliMatrix({ metrics = [], maxPerRow = 6, error }) {
  const columns = useBalancedColumns(error ? 0 : metrics.length, maxPerRow);

  if (error) {
    return (
      <div className="cliagent-matrix cliagent-matrix--error">
        <Typography
          className="cliagent-matrix-error-text"
          sx={{ color: "error.main" }}
        >
          {typeof error === "string" ? error : "Failed to load Insights"}
        </Typography>
      </div>
    );
  }

  if (!metrics.length) return null;

  const total = metrics.length;
  const remainder = total % columns;
  const lastRowCount = remainder === 0 ? columns : remainder;
  const lastRowStart = total - lastRowCount;

  return (
    <div className="cliagent-matrix" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
      {metrics.map((m, i) => {
        const col = i % columns;
        const isFirstRow = i < columns;
        const isLastRow = i >= lastRowStart;
        const isFirstCol = col === 0;
        const isLastCol = col === columns - 1;
        const isLastCard = i === total - 1;
        const borderRadius = [
          isFirstRow && isFirstCol ? "8px" : "0",
          isFirstRow && isLastCol ? "8px" : "0",
          isLastRow && isLastCard ? "8px" : "0",
          isLastRow && isFirstCol ? "8px" : "0",
        ].join(" ");

        return (
          <CliMatrixCard
            key={m.id}
            metric={m}
            index={i}
            borderTop={isFirstRow}
            borderRight
            borderBottom
            borderLeft={isFirstCol}
            borderRadius={borderRadius}
          />
        );
      })}
    </div>
  );
}