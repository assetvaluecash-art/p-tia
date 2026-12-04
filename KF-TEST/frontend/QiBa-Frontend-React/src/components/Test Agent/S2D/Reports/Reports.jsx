import React, { useState, useRef } from "react";
import {
  Box,
  Typography,
  Button,
  Card as MuiCard,
  Tooltip,
  Chip,
  LinearProgress,
  Divider,
  IconButton,
  Collapse,
  CircularProgress,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
} from "@mui/material";
import CheckCircleOutlineIcon from "@mui/icons-material/CheckCircleOutline";
import DownloadOutlinedIcon from "@mui/icons-material/DownloadOutlined";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import FolderZipOutlinedIcon from "@mui/icons-material/FolderZipOutlined";
import AddCircleOutlineIcon from "@mui/icons-material/AddCircleOutline";
import BarChartOutlinedIcon from "@mui/icons-material/BarChartOutlined";
import TimerOutlinedIcon from "@mui/icons-material/TimerOutlined";
import ListAltOutlinedIcon from "@mui/icons-material/ListAltOutlined";
import BiotechOutlinedIcon from "@mui/icons-material/BiotechOutlined";
import TaskAltOutlinedIcon from "@mui/icons-material/TaskAltOutlined";
import ArticleOutlinedIcon from "@mui/icons-material/ArticleOutlined";
import TableChartOutlinedIcon from "@mui/icons-material/TableChartOutlined";
import DataObjectOutlinedIcon from "@mui/icons-material/DataObjectOutlined";
import CodeOutlinedIcon from "@mui/icons-material/CodeOutlined";
import InsertDriveFileOutlinedIcon from "@mui/icons-material/InsertDriveFileOutlined";
import ExpandMoreOutlinedIcon from "@mui/icons-material/ExpandMoreOutlined";
import ExpandLessOutlinedIcon from "@mui/icons-material/ExpandLessOutlined";
import AutoAwesomeOutlinedIcon from "@mui/icons-material/AutoAwesomeOutlined";
import XLSX from "xlsx-js-style";
import { getViewDetails } from "../s2dService";
import { showAlert } from "../../../../common/AlertMessage";
import FilePreviewModal from "../../../../common/FilePreviewModal";

const T = {
  bg: "#F4F5F7",
  surface: "#FFFFFF",
  border: "#E5E7EB",
  border2: "#D1D5DB",
  text: "#111827",
  muted: "#6B7280",
  subtle: "#9CA3AF",
  accent: "#7C3AED",
  accentBg: "#F5F3FF",
  accentMid: "#DDD6FE",
  green: "#059669",
  greenBg: "#ECFDF5",
  greenMid: "#A7F3D0",
  red: "#DC2626",
  redBg: "#FEF2F2",
  amber: "#D97706",
  amberBg: "#FFFBEB",
  blue: "#2563EB",
  blueBg: "#EFF6FF",
  blueMid: "#BFDBFE",
  navy: "#1E1B4B",
};

const Card = ({ children, highlight, style }) => (
  <MuiCard
    sx={{
      p: 2,
      borderRadius: "0.625rem",
      background: T.surface,
      border: `0.0625rem solid ${highlight || T.border}`,
      boxShadow: "0 0.0625rem 0.125rem rgba(0,0,0,0.05)",
      ...style,
    }}
  >
    {children}
  </MuiCard>
);

const Label = ({ children, style }) => (
  <Typography
    sx={{
      fontSize: "0.7875rem",
      fontWeight: 700,
      color: T.muted,
      letterSpacing: "0.03125rem",
      textTransform: "uppercase",
      ...style,
    }}
  >
    {children}
  </Typography>
);

const colorMap = {
  green: { color: T.green, bg: T.greenBg, border: T.greenMid },
  amber: { color: T.amber, bg: T.amberBg, border: "#FCD34D" },
  blue: { color: T.blue, bg: T.blueBg, border: T.blueMid },
  purple: { color: T.accent, bg: T.accentBg, border: T.accentMid },
  error: { color: T.red, bg: T.redBg, border: "#FCA5A5" },
};

const Pill = ({ children, color = "blue" }) => {
  const c = colorMap[color] || colorMap.blue;
  return (
    <Box
      sx={{
        fontSize: "0.7875rem",
        px: 1.2,
        py: 0.3,
        borderRadius: "0.375rem",
        background: c.bg,
        border: `0.0625rem solid ${c.border}`,
        color: c.color,
        fontWeight: 700,
        whiteSpace: "nowrap",
        letterSpacing: "0.01875rem",
        width: "fit-content",
        maxWidth: "100%",
        overflow: "hidden",
        textOverflow: "ellipsis",
        display: "inline-block",
      }}
    >
      {children}
    </Box>
  );
};
const EllipsisWithTooltip = ({ children, sx = {} }) => {
  const text = children == null || children === "" ? "—" : String(children);
  return (
    <Tooltip title={text} enterDelay={300}>
      <Box
        component="span"
        sx={{
          display: "block",
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
          minWidth: 0,
          maxWidth: "100%",
          ...sx,
        }}
      >
        {text}
      </Box>
    </Tooltip>
  );
};

const fileTypeConfig = {
  Excel: {
    color: "green",
    Icon: TableChartOutlinedIcon,
    ext: ".xlsx",
    mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  },
  JSON: {
    color: "blue",
    Icon: DataObjectOutlinedIcon,
    ext: ".json",
    mime: "application/json",
  },
  Gherkin: {
    color: "purple",
    Icon: CodeOutlinedIcon,
    ext: ".feature",
    mime: "text/plain",
  },
  CSV: {
    color: "amber",
    Icon: InsertDriveFileOutlinedIcon,
    ext: ".csv",
    mime: "text/csv",
  },
  PDF: {
    color: "error",
    Icon: ArticleOutlinedIcon,
    ext: ".pdf",
    mime: "application/pdf",
  },
};

const statIconMap = {
  "Total Time": TimerOutlinedIcon,
  "Test Ideas": ListAltOutlinedIcon,
  "Test Cases": BiotechOutlinedIcon,
  Automatable: TaskAltOutlinedIcon,
  Artefacts: ArticleOutlinedIcon,
};

const statColorMap = {
  "Total Time": T.amber,
  "Test Ideas": T.blue,
  "Test Cases": T.accent,
  Automatable: T.green,
  Artefacts: T.muted,
};

const STAGE_LABEL_MAP = {
  scorer: "Assessment",
  uplift: "Enrichment",
  "ts idea": "Test Ideas",
  tc: "Test Cases",
  bdd: "BDD",
  scorer_agent_v2: "Assessment",
  uplift_agent_v2: "Enrichment",
  testscenario_agent_v2: "Test Ideas",
  testcase_agent_v4: "Test Cases",
  bdd_agent_v3: "BDD",
};

const TYPE_COLORS = {
  Positive: "#22C55E",
  Negative: "#EF4444",
  Edge: "#8B5CF6",
  Boundary: "#F59E0B",
  Regulatory: "#8B5CF6",
  Data: "#F59E0B",
};

const PRIORITY_COLORS = {
  P0: "#EF4444",
  P1: "#F97316",
  P2: "#EAB308",
  P3: "#22C55E",
};

const LAYER_COLORS = {
  System: "#3B82F6",
  Integration: "#14B8A6",
  Component: "#8B5CF6",
  CIT: "#3B82F6",
  SIT: "#14B8A6",
  UAT: "#8B5CF6",
};

const FALLBACK_PALETTE = [
  "#22C55E",
  "#EF4444",
  "#8B5CF6",
  "#F59E0B",
  "#3B82F6",
  "#14B8A6",
];

const getDistColor = (label, map, index = 0) =>
  map[label] || FALLBACK_PALETTE[index % FALLBACK_PALETTE.length];

const hasDistribution = (arr) => Array.isArray(arr) && arr.length > 0;

const DonutChart = ({
  items = [],
  colorMap = {},
  size = 120,
  stroke = 18,
  centerLabel,
  centerSub,
}) => {
  const total = items.reduce((sum, i) => sum + (Number(i.count) || 0), 0) || 1;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <Box
      sx={{ position: "relative", width: size, height: size, flexShrink: 0 }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#F3F4F6"
          strokeWidth={stroke}
        />
        {items.map((item, idx) => {
          const value = Number(item.count) || 0;
          const dash = (value / total) * circumference;
          const color = getDistColor(item.label, colorMap, idx);
          const el = (
            <circle
              key={`${item.label}-${idx}`}
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={color}
              strokeWidth={stroke}
              strokeDasharray={`${dash} ${circumference - dash}`}
              strokeDashoffset={-offset}
              strokeLinecap="butt"
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
            />
          );
          offset += dash;
          return el;
        })}
      </svg>
      <Box
        sx={{
          position: "absolute",
          inset: 0,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          pointerEvents: "none",
        }}
      >
        <Typography
          sx={{
            fontSize: "1.35rem",
            fontWeight: 800,
            color: T.text,
            lineHeight: 1,
          }}
        >
          {centerLabel}
        </Typography>
        {centerSub && (
          <Typography
            sx={{
              fontSize: "0.725rem",
              color: T.muted,
              fontWeight: 600,
              mt: 0.25,
            }}
          >
            {centerSub}
          </Typography>
        )}
      </Box>
    </Box>
  );
};

const DistLegend = ({ items = [], colorMap = {} }) => (
  <Box
    sx={{
      display: "flex",
      flexDirection: "column",
      gap: 0.85,
      flex: "1 1 160px",
    }}
  >
    {items.map((item, idx) => {
      const color = getDistColor(item.label, colorMap, idx);
      const pct =
        item.percent != null ? Number(item.percent).toFixed(1) : "0.0";
      return (
        <Box
          key={`${item.label}-${idx}`}
          sx={{
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "space-between",
            gap: 1,
          }}
        >
          <Box
            sx={{
              display: "flex",
              alignItems: "flex-start",
              gap: 0.75,
              minWidth: 0,
              flex: 1,
            }}
          >
            <Box
              sx={{
                width: "0.5rem",
                height: "0.5rem",
                borderRadius: "50%",
                background: color,
                flexShrink: 0,
                mt: "0.35rem",
              }}
            />
            <Typography
              sx={{
                fontSize: "0.8125rem",
                color: T.text,
                fontWeight: 500,
                lineHeight: 1.35,
                wordBreak: "break-word",
              }}
            >
              {item.label}
            </Typography>
          </Box>
          <Typography
            sx={{
              fontSize: "0.8125rem",
              color: T.muted,
              fontWeight: 600,
              whiteSpace: "nowrap",
              fontVariantNumeric: "tabular-nums",
              flexShrink: 0,
            }}
          >
            {item.count} ({pct}%)
          </Typography>
        </Box>
      );
    })}
  </Box>
);
 

const DistributionCard = ({ title, items, colorMap }) => {
  const total = items.reduce((sum, i) => sum + (Number(i.count) || 0), 0);
  return (
    <Card
      style={{
        padding: "1rem 1.1rem",
        height: "100%",
        overflow: "visible",
      }}
    >
      <Typography
        sx={{ fontSize: "0.9125rem", fontWeight: 700, color: T.text, mb: 1.5 }}
      >
        {title}
      </Typography>
      <Box
        sx={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "center",
          alignItems: "center",
          gap: 2,
          overflow: "visible",
        }}
      >
        <DonutChart
          items={items}
          colorMap={colorMap}
          centerLabel={String(total)}
          centerSub="Total"
        />
        <DistLegend items={items} colorMap={colorMap} />
      </Box>
    </Card>
  );
};
 

const PriorityBarsCard = ({ items = [] }) => (
  <Card style={{ padding: "1rem 1.1rem", height: "100%" }}>
    <Typography
      sx={{ fontSize: "0.9125rem", fontWeight: 700, color: T.text, mb: 1.5 }}
    >
      Priority Distribution
    </Typography>
    <Box sx={{ display: "flex", flexDirection: "column", gap: 1.25 }}>
      {items.map((item, idx) => {
        const color = getDistColor(item.label, PRIORITY_COLORS, idx);
        const pct = Number(item.percent) || 0;
        return (
          <Box
            key={`${item.label}-${idx}`}
            sx={{
              display: "grid",
              gridTemplateColumns: "2.25rem 1fr auto",
              alignItems: "center",
              gap: 1,
            }}
          >
            <Typography
              sx={{ fontSize: "0.8125rem", fontWeight: 700, color: T.text }}
            >
              {item.label}
            </Typography>
            <Box
              sx={{
                height: "0.5rem",
                borderRadius: "999px",
                background: "#F3F4F6",
                overflow: "hidden",
              }}
            >
              <Box
                sx={{
                  width: `${Math.min(Math.max(pct, 0), 100)}%`,
                  height: "100%",
                  borderRadius: "999px",
                  background: color,
                }}
              />
            </Box>
            <Typography
              sx={{
                fontSize: "0.8125rem",
                color: T.muted,
                fontWeight: 600,
                whiteSpace: "nowrap",
                minWidth: "5.5rem",
                textAlign: "right",
                fontVariantNumeric: "tabular-nums",
              }}
            >
              {item.count} ({pct.toFixed(1)}%)
            </Typography>
          </Box>
        );
      })}
    </Box>
  </Card>
);

const AutomationGaugeCard = ({ readiness = {}, totalTestCases }) => {
  const automatable = Number(readiness.automatable) || 0;
  const manualOnly = Number(readiness.manual_only) || 0;
  const notApplicable =
    readiness.not_applicable != null
      ? Number(readiness.not_applicable) || 0
      : Math.max((Number(totalTestCases) || 0) - automatable - manualOnly, 0);
  const percent =
    readiness.percent != null
      ? Number(readiness.percent)
      : automatable + manualOnly + notApplicable > 0
        ? (automatable / (automatable + manualOnly + notApplicable)) * 100
        : 0;

  const size = 160;
  const stroke = 14;
  const radius = (size - stroke) / 2;
  const cx = size / 2;
  const cy = size / 2;
  const startAngle = Math.PI;
  const endAngle = 0;
  const polar = (angle) => ({
    x: cx + radius * Math.cos(angle),
    y: cy - radius * Math.sin(angle),
  });
  const start = polar(startAngle);
  const end = polar(endAngle);
  const progressAngle =
    startAngle - (Math.min(Math.max(percent, 0), 100) / 100) * Math.PI;
  const progress = polar(progressAngle);

  return (
    <Card style={{ padding: "1rem 1.1rem", height: "100%" }}>
      <Typography
        sx={{ fontSize: "0.9125rem", fontWeight: 700, color: T.text, mb: 0.5 }}
      >
        Automation Readiness
      </Typography>
      <Box
        sx={{ display: "flex", flexDirection: "column", alignItems: "center" }}
      >
        <Box
          sx={{
            position: "relative",
            width: size,
            height: size / 2 + 28,
            mt: 0.5,
          }}
        >
          <svg
            width={size}
            height={size / 2 + 8}
            viewBox={`0 0 ${size} ${size / 2 + 8}`}
          >
            <path
              d={`M ${start.x} ${start.y} A ${radius} ${radius} 0 0 1 ${end.x} ${end.y}`}
              fill="none"
              stroke="#E5E7EB"
              strokeWidth={stroke}
              strokeLinecap="round"
            />
            {percent > 0 && (
              <path
                d={`M ${start.x} ${start.y} A ${radius} ${radius} 0 0 1 ${progress.x} ${progress.y}`}
                fill="none"
                stroke="#22C55E"
                strokeWidth={stroke}
                strokeLinecap="round"
              />
            )}
          </svg>
          <Box
            sx={{
              position: "absolute",
              left: 0,
              right: 0,
              top: "42%",
              textAlign: "center",
            }}
          >
            <Typography
              sx={{
                fontSize: "1.5rem",
                fontWeight: 800,
                color: T.text,
                lineHeight: 1,
              }}
            >
              {percent.toFixed(1)}%
            </Typography>
            <Typography
              sx={{
                fontSize: "0.725rem",
                color: T.muted,
                fontWeight: 600,
                mt: 0.25,
              }}
            >
              Automatable
            </Typography>
          </Box>
          <Typography
            sx={{
              position: "absolute",
              left: 10,
              bottom: 0,
              fontSize: "0.6625rem",
              color: T.subtle,
              fontWeight: 600,
            }}
          >
            0%
          </Typography>
          <Typography
            sx={{
              position: "absolute",
              right: 4,
              bottom: 0,
              fontSize: "0.6625rem",
              color: T.subtle,
              fontWeight: 600,
            }}
          >
            100%
          </Typography>
        </Box>

        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr 1fr",
            width: "100%",
            mt: 1.5,
            pt: 1.25,
            borderTop: `0.0625rem solid ${T.border}`,
          }}
        >
          {[
            { label: "Automatable", value: automatable, color: T.green },
            { label: "Manual Only", value: manualOnly, color: T.amber },
            { label: "Not Applicable", value: notApplicable, color: T.text },
          ].map((row) => (
            <Box key={row.label} sx={{ textAlign: "center" }}>
              <Typography
                sx={{
                  fontSize: "1rem",
                  fontWeight: 800,
                  color: row.color,
                  lineHeight: 1.2,
                }}
              >
                {row.value}
              </Typography>
              <Typography
                sx={{
                  fontSize: "0.6625rem",
                  color: T.muted,
                  fontWeight: 600,
                  mt: 0.25,
                }}
              >
                {row.label}
              </Typography>
            </Box>
          ))}
        </Box>
      </Box>
    </Card>
  );
};

const DashboardDistributionCards = ({ dashboard = {} }) => {
  const typeDist = dashboard.test_type_distribution;
  const priorityDist = dashboard.priority_distribution;
  const layerDist = dashboard.execution_layer_distribution;
  const readiness = dashboard.automation_readiness;

  const showType = hasDistribution(typeDist);
  const showPriority = hasDistribution(priorityDist);
  const showLayer = hasDistribution(layerDist);
  const showReadiness =
    readiness &&
    typeof readiness === "object" &&
    (readiness.percent != null ||
      readiness.automatable != null ||
      readiness.manual_only != null);

  const cards = [
    showType && (
      <DistributionCard
        key="type"
        title="Test Case Distribution (By Type)"
        items={typeDist}
        colorMap={TYPE_COLORS}
      />
    ),
    showPriority && <PriorityBarsCard key="priority" items={priorityDist} />,
    showReadiness && (
      <AutomationGaugeCard
        key="readiness"
        readiness={readiness}
        totalTestCases={dashboard.total_test_cases}
      />
    ),
    showLayer && (
      <DistributionCard
        key="layer"
        title="Execution Layer Distribution"
        items={layerDist}
        colorMap={LAYER_COLORS}
      />
    ),
  ].filter(Boolean);

  if (cards.length === 0) return null;

  return (
    <Box
      sx={{
        display: "grid",
        gridTemplateColumns: {
          xs: "1fr",
          sm: "1fr 1fr",
          lg: `repeat(${Math.min(cards.length, 4)}, 1fr)`,
        },
        gap: 1.5,
        mb: 2,
      }}
    >
      {cards}
    </Box>
  );
};

const ARTEFACT_FILENAME_SUFFIX_MAP = {
  "Test_Ideas.xlsx": { suffix: "Test_Ideas", ext: "xlsx" },
  "Test_Cases.xlsx": { suffix: "Test_Cases", ext: "xlsx" },
  "BDD.json": { suffix: "BDD_Json", ext: "json" },
  "BDD.feature": { suffix: "BDD_Feature_File", ext: "feature" },
};

const buildTimestamp = () => {
  const now = new Date();
  return `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}_${String(now.getHours()).padStart(2, "0")}${String(now.getMinutes()).padStart(2, "0")}${String(now.getSeconds()).padStart(2, "0")}`;
};

const buildArtefactFileName = (artefactName, storyId) => {
  const meta = ARTEFACT_FILENAME_SUFFIX_MAP[artefactName];
  if (!meta) return artefactName;
  const prefix = String(storyId ?? "").toUpperCase();
  return `${prefix}_${meta.suffix}_${buildTimestamp()}.${meta.ext}`;
};

const sumTotalTime = (totalTimeArr = []) => {
  if (!Array.isArray(totalTimeArr) || totalTimeArr.length === 0) return "-";
  let totalSeconds = 0;
  totalTimeArr.forEach((entry) => {
    const val = Object.values(entry)[0] || "";
    const mMatch = val.match(/(\d+)m/);
    const sMatch = val.match(/(\d+)s/);
    totalSeconds += (mMatch ? parseInt(mMatch[1]) : 0) * 60;
    totalSeconds += sMatch ? parseInt(sMatch[1]) : 0;
  });
  if (totalSeconds === 0) return "-";
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
};

const formatCompletedAt = (iso) => {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const formatted = d.toLocaleString("en-US", {
    timeZone: "Asia/Kolkata",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
  return `${formatted} IST`;
};

const getWorkflowStatusStyle = (status = "") => {
  const s = String(status).toLowerCase();
  if (s.includes("complete") || s.includes("success")) {
    return { color: T.green, bg: T.greenBg, border: T.greenMid };
  }
  if (s.includes("fail") || s.includes("error")) {
    return { color: T.red, bg: T.redBg, border: "#FCA5A5" };
  }
  if (s.includes("progress") || s.includes("running")) {
    return { color: T.blue, bg: T.blueBg, border: T.blueMid };
  }
  return { color: T.amber, bg: T.amberBg, border: "#FCD34D" };
};

const buildStats = (dashboard = {}) => {
  const autoCount = dashboard.automatable_test_cases;
  const autoPct = dashboard.automation_readiness?.percent;
  let automatableValue = "-";
  if (autoCount != null) {
    automatableValue = autoPct != null ? `${autoCount}` : String(autoCount);
  }

  return [
    {
      label: "Total Time",
      value: sumTotalTime(dashboard.total_time),
      breakdown: Array.isArray(dashboard.total_time)
        ? dashboard.total_time.map((entry) => {
            const key = Object.keys(entry)[0];
            return {
              stage: STAGE_LABEL_MAP[key] || key,
              time: entry[key],
            };
          })
        : [],
    },
    { label: "Test Ideas", value: String(dashboard.total_scenarios ?? "-") },
    { label: "Test Cases", value: String(dashboard.total_test_cases ?? "-") },
    { label: "Automatable", value: automatableValue },
    { label: "Artefacts", value: String(dashboard.total_artefacts ?? "-") },
  ];
};

const WorkflowStatusCard = ({ status, completedAt }) => {
  if (!status) return null;
  const style = getWorkflowStatusStyle(status);
  const completedLabel = formatCompletedAt(completedAt);

  return (
    <Box sx={{ display: "flex", height: "100%", minWidth: 0 }}>
      <Card
        style={{
          padding: "0.75rem 0.85rem",
          width: "100%",
          flex: 1,
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          minHeight: "5.75rem",
          overflow: "visible",
        }}
      >
        <Box>
          <Typography
            sx={{
              fontSize: "0.8rem",
              fontWeight: 700,
              color: T.text,
              mb: 0.75,
              whiteSpace: "nowrap",
            }}
          >
            Workflow Status
          </Typography>
          <Box
            sx={{
              display: "inline-flex",
              alignItems: "center",
              gap: 0.5,
              px: 1,
              py: 0.3,
              borderRadius: "999px",
              background: style.bg,
              border: `0.0625rem solid ${style.border}`,
              width: "fit-content",
              maxWidth: "100%",
            }}
          >
            <Box
              sx={{
                width: "0.4rem",
                height: "0.4rem",
                borderRadius: "50%",
                background: style.color,
                flexShrink: 0,
              }}
            />
            <Typography
              sx={{
                fontSize: "0.75rem",
                fontWeight: 700,
                color: style.color,
                lineHeight: 1.2,
                whiteSpace: "nowrap",
              }}
            >
              {status}
            </Typography>
          </Box>
        </Box>

        {completedLabel && (
          <Box sx={{ mt: 1 }}>
            <Typography
              sx={{
                fontSize: "0.675rem",
                color: T.muted,
                fontWeight: 500,
                mb: 0.15,
                whiteSpace: "nowrap",
              }}
            >
              Completed On
            </Typography>
            <Typography
              sx={{
                fontSize: "0.7875rem",
                fontWeight: 700,
                color: T.text,
                lineHeight: 1.25,
                wordBreak: "break-word",
              }}
            >
              {completedLabel}
            </Typography>
          </Box>
        )}
      </Card>
    </Box>
  );
};

const StageBreakdownTooltip = ({ breakdown }) => (
  <Tooltip
    placement="top"
    arrow
    componentsProps={{
      tooltip: {
        sx: {
          bgcolor: T.navy,
          border: `0.0625rem solid rgba(255,255,255,0.12)`,
          borderRadius: "0.5rem",
          p: 0,
          boxShadow: "0 0.5rem 2rem rgba(0,0,0,0.28)",
          maxWidth: "14rem",
        },
      },
      arrow: { sx: { color: T.navy } },
    }}
    title={
      <Box sx={{ p: 1.25 }}>
        <Typography
          sx={{
            fontSize: "0.725rem",
            fontWeight: 700,
            color: "rgba(255,255,255,0.5)",
            letterSpacing: "0.03125rem",
            textTransform: "uppercase",
            mb: 0.75,
          }}
        >
          Stage Breakdown
        </Typography>
        {breakdown.map((item, idx) => (
          <Box
            key={idx}
            sx={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 1.5,
              py: 0.45,
              borderBottom:
                idx < breakdown.length - 1
                  ? "0.0625rem solid rgba(255,255,255,0.08)"
                  : "none",
            }}
          >
            <Typography
              sx={{
                fontSize: "0.7875rem",
                color: "rgba(255,255,255,0.75)",
                fontWeight: 500,
              }}
            >
              {item.stage}
            </Typography>
            <Typography
              sx={{
                fontSize: "0.7875rem",
                fontWeight: 700,
                color: "#fff",
                fontVariantNumeric: "tabular-nums",
              }}
            >
              {item.time}
            </Typography>
          </Box>
        ))}
      </Box>
    }
  >
    <Box
      component="span"
      sx={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        width: "0.8rem",
        height: "0.8rem",
        borderRadius: "50%",
        border: `0.09375rem solid ${T.muted}`,
        color: T.muted,
        fontSize: "0.6rem",
        fontWeight: 800,
        cursor: "default",
        lineHeight: 1,
        flexShrink: 0,
        "&:hover": { borderColor: T.accent, color: T.accent },
      }}
    >
      i
    </Box>
  </Tooltip>
);

const StatCard = ({ label, value, breakdown = [] }) => {
  const StatIcon = statIconMap[label] || ArticleOutlinedIcon;
  const accentColor = statColorMap[label] || T.accent;

  return (
    <Box sx={{ display: "flex", height: "100%", minWidth: 0 }}>
      <Card
        style={{
          padding: "0.75rem 0.85rem",
          width: "100%",
          flex: 1,
          minHeight: "5.75rem",
          display: "flex",
          flexDirection: "column",
          overflow: "visible",
        }}
      >
        <Box
          sx={{ display: "flex", alignItems: "center", gap: 0.75, mb: 0.75 }}
        >
          <Box
            sx={{
              width: "1.5rem",
              height: "1.5rem",
              borderRadius: "0.375rem",
              background: `${accentColor}18`,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            <StatIcon sx={{ fontSize: "0.9rem", color: accentColor }} />
          </Box>
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 0.4,
              flex: 1,
              minWidth: 0,
            }}
          >
            <Typography
              sx={{
                fontSize: "0.8rem",
                fontWeight: 700,
                color: T.text,
                lineHeight: 1.2,
                whiteSpace: "nowrap",
              }}
            >
              {label}
            </Typography>
            {label === "Total Time" && breakdown.length > 0 && (
              <StageBreakdownTooltip breakdown={breakdown} />
            )}
          </Box>
        </Box>

        <Box
          sx={{
            flex: 1,
            display: "flex",
            alignItems: "center",
            ml: "2.25rem",
            pb: "0.85rem",
          }}
        >
          <Typography
            sx={{
              fontSize: "1.35rem",
              fontWeight: 800,
              color: accentColor,
              lineHeight: 1.15,
              whiteSpace: "nowrap",
            }}
          >
            {value}
          </Typography>
        </Box>
      </Card>
    </Box>
  );
};

const HARDCODED_ARTEFACTS = [
  { name: "Test_Ideas.xlsx", type: "Excel", size: null, step_order: 2 },
  { name: "Test_Cases.xlsx", type: "Excel", size: null, step_order: 3 },
  { name: "BDD.json", type: "JSON", size: null, step_order: 4 },
  { name: "BDD.feature", type: "Gherkin", size: null, step_order: 4 },
];

const triggerBlobDownload = (blob, filename) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};

const XLSX_EXCLUDE_KEYS = [
  "id",
  "is_deleted",
  "is_edited",
  "is_selected",
  "is_user_created",
];

const stripXlsxKeys = (arr) =>
  arr.map((row) => {
    const clean = { ...row };
    XLSX_EXCLUDE_KEYS.forEach((k) => delete clean[k]);
    return clean;
  });

const filterDownloadRows = (rows) =>
  (Array.isArray(rows) ? rows : []).filter(
    (r) => !!r.is_selected && !r.is_deleted,
  );

const THIN_BORDER = {
  top: { style: "thin", color: { rgb: "000000" } },
  bottom: { style: "thin", color: { rgb: "000000" } },
  left: { style: "thin", color: { rgb: "000000" } },
  right: { style: "thin", color: { rgb: "000000" } },
};

const IDEAS_EXCEL_COLORS = {
  blue: { header: "4472C4", body: "DDEBF7" },
  green: { header: "548235", body: "C6EFCE" },
};

const IDEAS_GREEN_KEYS = new Set([
  "Origin",
  "AC_ID",
  "Impact_Reference",
  "AC_Text",
  "Tier1_risk",
  "primary_risk_name",
  "Tier1_Reason",
  "Tier2_Score",
  "Tier2_Defect_History",
  "Tier2_Leakage_History",
  "repeat_pattern",
  "Final_Fused_Risk",
  "Fusion_Reason",
  "nfr_id",
  "notes_assumptions",
]);

const getIdeasGroup = (key) => (IDEAS_GREEN_KEYS.has(key) ? "green" : "blue");

const CASES_EXCEL_COLORS = {
  blue: { header: "4472C4", body: "DDEBF7" },
  green: { header: "548235", body: "C6EFCE" },
  orange: { header: "ED7D31", body: "FCE4D6" },
  none: { header: null, body: null },
};

const CASES_COLUMN_GROUP_MAP = {
  test_case_id: "blue",
  description: "blue",
  preconditions: "blue",
  test_steps: "blue",
  expected_outcome: "blue",
  test_data_guidelines: "blue",
  test_data: "blue",
  module: "blue",
  function: "blue",
  sub_function: "blue",
  flow_type: "blue",
  test_type: "blue",
  test_principles: "blue",
  execution_layer: "blue",
  execution_priority: "blue",
  scenario_id: "green",
  scenario_title: "green",
  scenario_intent: "green",
  Impact_Reference: "green",
  key_business_rules: "green",
  scenario_origin: "green",
  tier1_risk_band: "orange",
  tier2_risk_band: "orange",
  fused_risk_band: "orange",
  risk_explainability: "orange",
  reuse_decision: "orange",
  linked_test_ids: "orange",
  purpose: "none",
};

const CASES_COLUMN_WIDTH_MAP = {
  test_case_id: 25,
  description: 80,
  preconditions: 80,
  test_steps: 80,
  expected_outcome: 80,
  test_data_guidelines: 80,
  test_data: 18,
  module: 11,
  function: 29,
  sub_function: 33,
  flow_type: 9,
  test_type: 11,
  test_principles: 15,
  execution_layer: 15,
  execution_priority: 18,
  scenario_id: 19,
  scenario_title: 59,
  scenario_intent: 80,
  Impact_Reference: 51,
  key_business_rules: 80,
  scenario_origin: 15,
  tier1_risk_band: 15,
  tier2_risk_band: 26,
  fused_risk_band: 15,
  risk_explainability: 80,
  reuse_decision: 14,
  linked_test_ids: 23,
  purpose: 80,
};

//Order
const ORDER_ID_MAP = {
  test_case_id: 1,
  description: 2,
  preconditions: 3,
  test_steps: 4,
  expected_outcome: 5,
  test_data_guidelines: 6,
  test_data: 7,
  module: 8,
  function: 9,
  sub_function: 10,
  flow_type: 11,
  test_type: 12,
  test_principles: 13,
  execution_layer: 14,
  execution_priority: 15,
  scenario_id: 16,
  scenario_title: 17,
  scenario_intent: 18,
  Impact_Reference: 19,
  key_business_rules: 20,
  scenario_origin: 21,
  tier1_risk_band: 22,
  tier2_risk_band: 23,
  fused_risk_band: 24,
  risk_explainability: 25,
  reuse_decision: 26,
  linked_test_ids: 27,
  purpose: 28,
};

const getCasesColumnMeta = (rawRows, columnDetails) => {
  if (Array.isArray(columnDetails) && columnDetails.length > 0) {
    return columnDetails
      .filter((c) => c && c.id && c.id !== "test_data")
      .map((c) => ({ id: c.id, label: c.label ?? c.id }))
      .sort(
        (a, b) =>
          (ORDER_ID_MAP[a.id] ?? Number.MAX_SAFE_INTEGER) -
          (ORDER_ID_MAP[b.id] ?? Number.MAX_SAFE_INTEGER),
      );
  }

  const keys = Array.from(
    rawRows.reduce((set, row) => {
      Object.keys(row).forEach((k) => {
        if (k !== "test_data") set.add(k);
      });
      return set;
    }, new Set()),
  ).sort(
    (a, b) =>
      (ORDER_ID_MAP[a] ?? Number.MAX_SAFE_INTEGER) -
      (ORDER_ID_MAP[b] ?? Number.MAX_SAFE_INTEGER),
  );
  return keys.map((id) => ({ id, label: id }));
};
const getIdeasColumnMeta = (rawRows, columnDetails) => {
  if (Array.isArray(columnDetails) && columnDetails.length > 0) {
    return columnDetails
      .filter((c) => c && c.id)
      .map((c) => ({ id: c.id, label: c.label ?? c.id }));
  }

  const keys = Array.from(
    rawRows.reduce((set, row) => {
      Object.keys(row).forEach((k) => set.add(k));
      return set;
    }, new Set()),
  );
  return keys.map((id) => ({ id, label: id }));
};

const getCasesGroupColors = (key) =>
  CASES_EXCEL_COLORS[CASES_COLUMN_GROUP_MAP[key] || "blue"];

const normaliseCasesRows = (rawRows) =>
  rawRows.map((r) => ({
    ...r,
    linked_test_ids: Array.isArray(r.linked_test_ids)
      ? r.linked_test_ids.join(", ")
      : (r.linked_test_ids ?? ""),
    test_steps: Array.isArray(r.test_steps)
      ? r.test_steps.map((s, i) => `${i + 1}. ${s}`).join("\n")
      : (r.test_steps ?? ""),
  }));

const buildIdeasSheet = (rawRows, columnDetails) => {
  const cleanRows = stripXlsxKeys(filterDownloadRows(rawRows));

  const columnMeta = getIdeasColumnMeta(cleanRows, columnDetails);
  const keys = columnMeta.map((c) => c.id);
  const labels = columnMeta.map((c) => c.label);

  const aoa = [
    labels,
    ...cleanRows.map((row) => keys.map((k) => row[k] ?? "")),
  ];
  const worksheet = XLSX.utils.aoa_to_sheet(aoa);

  const numRows = cleanRows.length + 1;
  const numCols = keys.length;
  const fullRange = {
    s: { r: 0, c: 0 },
    e: { r: numRows - 1, c: numCols - 1 },
  };
  worksheet["!ref"] = XLSX.utils.encode_range(fullRange);

  for (let C = 0; C < numCols; C++) {
    const { header: headerColor, body: bodyColor } =
      IDEAS_EXCEL_COLORS[getIdeasGroup(keys[C])];

    const headerRef = XLSX.utils.encode_cell({ r: 0, c: C });
    if (!worksheet[headerRef])
      worksheet[headerRef] = { t: "s", v: labels[C] ?? "" };
    worksheet[headerRef].s = {
      font: { bold: true, color: { rgb: "FFFFFF" }, name: "Calibri", sz: 11 },
      fill: { patternType: "solid", fgColor: { rgb: headerColor } },
      alignment: { horizontal: "center", vertical: "center", wrapText: true },
      border: THIN_BORDER,
    };

    for (let R = 1; R < numRows; R++) {
      const cellRef = XLSX.utils.encode_cell({ r: R, c: C });
      if (!worksheet[cellRef]) worksheet[cellRef] = { t: "s", v: "" };
      worksheet[cellRef].s = {
        font: { name: "Calibri", sz: 11, color: { rgb: "000000" } },
        fill: { patternType: "solid", fgColor: { rgb: bodyColor } },
        alignment: { vertical: "top", wrapText: true },
        border: THIN_BORDER,
      };
    }
  }

  worksheet["!cols"] = keys.map(() => ({ wch: 25 }));
  worksheet["!rows"] = [{ hpt: 25 }];
  return worksheet;
};

const buildCasesSheet = (rawRows, columnDetails) => {
  const cleanRows = stripXlsxKeys(rawRows);

  const columnMeta = getCasesColumnMeta(cleanRows, columnDetails);
  const keys = columnMeta.map((c) => c.id);
  const labels = columnMeta.map((c) => c.label);

  const aoa = [
    labels,
    ...cleanRows.map((row) => keys.map((k) => row[k] ?? "")),
  ];
  const worksheet = XLSX.utils.aoa_to_sheet(aoa);

  const numRows = cleanRows.length + 1;
  const numCols = keys.length;
  const fullRange = {
    s: { r: 0, c: 0 },
    e: { r: numRows - 1, c: numCols - 1 },
  };
  worksheet["!ref"] = XLSX.utils.encode_range(fullRange);

  for (let C = 0; C < numCols; C++) {
    const { header: headerColor, body: bodyColor } = getCasesGroupColors(
      keys[C],
    );

    const headerRef = XLSX.utils.encode_cell({ r: 0, c: C });
    if (!worksheet[headerRef])
      worksheet[headerRef] = { t: "s", v: labels[C] ?? "" };
    worksheet[headerRef].s = {
      font: { bold: true, name: "Calibri", sz: 11, color: { rgb: "000000" } },
      ...(headerColor
        ? { fill: { patternType: "solid", fgColor: { rgb: headerColor } } }
        : {}),
      alignment: { horizontal: "center", vertical: "top" },
      border: THIN_BORDER,
    };

    for (let R = 1; R < numRows; R++) {
      const cellRef = XLSX.utils.encode_cell({ r: R, c: C });
      if (!worksheet[cellRef]) worksheet[cellRef] = { t: "s", v: "" };
      worksheet[cellRef].s = {
        font: { name: "Calibri", sz: 11, color: { rgb: "000000" } },
        ...(bodyColor
          ? { fill: { patternType: "solid", fgColor: { rgb: bodyColor } } }
          : {}),
      };
    }
  }

  worksheet["!cols"] = keys.map((k) => ({
    wch: CASES_COLUMN_WIDTH_MAP[k] ?? 20,
  }));
  return worksheet;
};

const styleHeaderCell = (worksheet, ref, label, headerColor) => {
  if (!worksheet[ref]) worksheet[ref] = { t: "s", v: label ?? "" };
  worksheet[ref].s = {
    font: { bold: true, name: "Calibri", sz: 11, color: { rgb: "000000" } },
    ...(headerColor
      ? { fill: { patternType: "solid", fgColor: { rgb: headerColor } } }
      : {}),
    alignment: { horizontal: "center", vertical: "top" },
    border: THIN_BORDER,
  };
};

const styleBodyCell = (worksheet, ref, bodyColor) => {
  if (!worksheet[ref]) worksheet[ref] = { t: "s", v: "" };
  worksheet[ref].s = {
    font: { name: "Calibri", sz: 11, color: { rgb: "000000" } },
    ...(bodyColor
      ? { fill: { patternType: "solid", fgColor: { rgb: bodyColor } } }
      : {}),
  };
};

const applyUniformSheetStyling = (
  worksheet,
  numRows,
  colLabels,
  groupColors,
) => {
  const numCols = colLabels.length;
  const fullRange = {
    s: { r: 0, c: 0 },
    e: { r: numRows - 1, c: numCols - 1 },
  };
  worksheet["!ref"] = XLSX.utils.encode_range(fullRange);

  for (let C = 0; C < numCols; C++) {
    const headerRef = XLSX.utils.encode_cell({ r: 0, c: C });
    styleHeaderCell(worksheet, headerRef, colLabels[C], groupColors.header);

    for (let R = 1; R < numRows; R++) {
      const bodyRef = XLSX.utils.encode_cell({ r: R, c: C });
      styleBodyCell(worksheet, bodyRef, groupColors.body);
    }
  }
};

// Builds the "Execution Planner" tab from a stats object (Category > Classification > Count)
const buildPlannerSheet = (executionPlanner) => {
  const plannerRows = [];
  const flattenObj = (obj, prefix = "") => {
    Object.entries(obj).forEach(([k, v]) => {
      if (v !== null && typeof v === "object" && !Array.isArray(v)) {
        flattenObj(v, prefix ? `${prefix} > ${k}` : k);
      } else {
        plannerRows.push({
          "Distribution Category": prefix || k,
          Classification: k,
          "Count of Test cases": Array.isArray(v) ? v.join(", ") : v,
        });
      }
    });
  };
  flattenObj(executionPlanner || {});

  const plannerLabels = [
    "Distribution Category",
    "Classification",
    "Count of Test cases",
  ];
  const aoa = [
    plannerLabels,
    ...plannerRows.map((r) => plannerLabels.map((l) => r[l] ?? "")),
  ];
  const worksheet = XLSX.utils.aoa_to_sheet(aoa);
  applyUniformSheetStyling(
    worksheet,
    plannerRows.length + 1,
    plannerLabels,
    CASES_EXCEL_COLORS.blue,
  );
  worksheet["!cols"] = [{ wch: 28 }, { wch: 21 }, { wch: 19 }];
  return worksheet;
};

// Builds the "Reuse Traceability" tab from a list of { scenario_id, reuse_decision, linked_test_ids }
const buildReuseSheet = (reuseTraceability, columnDetails) => {
  const reuseKeys = ["test_case_id", "reuse_decision", "linked_test_ids"];
  const labelLookup = new Map(
    (Array.isArray(columnDetails) ? columnDetails : [])
      .filter((c) => c && c.id)
      .map((c) => [c.id, c.label ?? c.id]),
  );
  const reuseLabels = reuseKeys.map((k) => labelLookup.get(k) ?? k);

  const reuseRows = (reuseTraceability || []).map((r) => ({
    test_case_id: r.scenario_id ?? "",
    reuse_decision: r.reuse_decision ?? "",
    linked_test_ids: (r.linked_test_ids || []).join(", "),
  }));
  const aoa = [
    reuseLabels,
    ...reuseRows.map((r) => reuseKeys.map((k) => r[k] ?? "")),
  ];
  const worksheet = XLSX.utils.aoa_to_sheet(aoa);
  applyUniformSheetStyling(
    worksheet,
    reuseRows.length + 1,
    reuseLabels,
    CASES_EXCEL_COLORS.blue,
  );
  worksheet["!cols"] = [{ wch: 25 }, { wch: 14 }, { wch: 23 }];
  return worksheet;
};

const buildLiveExecutionPlanner = (rows) => {
  const originCounts = rows.reduce((acc, r) => {
    const rawOrigin = String(r.scenario_origin ?? r.Origin ?? "").trim();
    if (!rawOrigin) return acc;

    const label = rawOrigin
      .toUpperCase()
      .split("_")
      .filter(Boolean)
      .map((w) => w.charAt(0) + w.slice(1).toLowerCase())
      .join(" "); // "AC_SEEDED" -> "Ac Seeded", "IMPACT_ENRICHED" -> "Impact Enriched"

    const key = `${label} Count`;
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});

  return {
    "Overall Volume Summary": {
      "Total Test Cases": rows.length,
      ...originCounts,
    },
    "Execution Layer Distribution": {
      CIT: rows.filter(
        (r) => String(r.execution_layer ?? "").toUpperCase() === "CIT",
      ).length,
      SIT: rows.filter(
        (r) => String(r.execution_layer ?? "").toUpperCase() === "SIT",
      ).length,
      UAT: rows.filter(
        (r) => String(r.execution_layer ?? "").toUpperCase() === "UAT",
      ).length,
      MULTI: rows.filter(
        (r) => String(r.execution_layer ?? "").toUpperCase() === "MULTI",
      ).length,
    },
    "Priority Distribution": {
      P1: rows.filter(
        (r) => String(r.execution_priority ?? "").toUpperCase() === "P1",
      ).length,
      P2: rows.filter(
        (r) => String(r.execution_priority ?? "").toUpperCase() === "P2",
      ).length,
      P3: rows.filter(
        (r) => String(r.execution_priority ?? "").toUpperCase() === "P3",
      ).length,
    },
  };
};

const buildLiveReuseTraceability = (rows) =>
  rows.map((r) => ({
    scenario_id: r.scenario_id ?? "",
    reuse_decision: r.reuse_decision ?? "",
    linked_test_ids: Array.isArray(r.linked_test_ids)
      ? r.linked_test_ids
      : r.linked_test_ids
        ? String(r.linked_test_ids)
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
        : [],
  }));

// Builds the full 3-tab Test Cases workbook: Execution Planner + Test Cases + Reuse Traceability
const buildTestCasesWorkbook = (rawCasesData, columnDetails) => {
  const casesData = normaliseCasesRows(filterDownloadRows(rawCasesData));
  const executionPlanner = buildLiveExecutionPlanner(casesData);
  const reuseTraceability = buildLiveReuseTraceability(casesData);

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    workbook,
    buildPlannerSheet(executionPlanner),
    "Execution Planner",
  );
  XLSX.utils.book_append_sheet(
    workbook,
    buildCasesSheet(casesData, columnDetails),
    "Test Cases",
  );
  XLSX.utils.book_append_sheet(
    workbook,
    buildReuseSheet(reuseTraceability, columnDetails),
    "Reuse Traceability",
  );
  return workbook;
};

const workbookToFile = (workbook, filename) => {
  const buf = XLSX.write(workbook, { type: "array", bookType: "xlsx" });
  return new File([buf], filename, { type: fileTypeConfig.Excel.mime });
};

const buildArtefactFile = (response, artefactName, storyId) => {
  if (!response) throw new Error("Empty response from server.");

  if (artefactName === "Test_Ideas.xlsx") {
    const data = filterDownloadRows(response.test_sc_excel_json);
    if (data.length === 0) throw new Error("No Data Found For Test Ideas");
    const ws = buildIdeasSheet(data, response.tc_sc_column_details);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Test Ideas");
    return workbookToFile(wb, buildArtefactFileName(artefactName, storyId));
  }

  if (artefactName === "Test_Cases.xlsx") {
    const data = filterDownloadRows(response.test_case_excel_json);
    if (data.length === 0) throw new Error("No Data Found For Test Cases");
    const wb = buildTestCasesWorkbook(data, response.test_case_column_details);
    return workbookToFile(wb, buildArtefactFileName(artefactName, storyId));
  }

  if (artefactName === "BDD.json") {
    const data = response.bdd_resp_json_json_file;
    if (!data || typeof data !== "object")
      throw new Error("No data found for Test Cases JSON.");
    return new File(
      [JSON.stringify(data, null, 2)],
      buildArtefactFileName(artefactName, storyId),
      { type: fileTypeConfig.JSON.mime },
    );
  }

  if (artefactName === "BDD.feature") {
    const data = response.bdd_resp_json_feature_file;
    if (!data || typeof data !== "string")
      throw new Error("No data found for Test Cases feature file.");
    return new File([data], buildArtefactFileName(artefactName, storyId), {
      type: fileTypeConfig.Gherkin.mime,
    });
  }

  throw new Error(`Unknown artefact: ${artefactName}`);
};

// Shared styling for the two icon actions (Preview / Download) on each row.
const artefactActionIconSx = {
  width: "1.875rem",
  height: "1.875rem",
  borderRadius: "0.5rem",
  border: `0.0625rem solid ${T.border2}`,
  color: T.muted,
  "&:hover": { borderColor: T.accent, color: T.accent, background: T.accentBg },
};

const artefactTableHeaderCellSx = {
  fontSize: "0.7875rem",
  fontWeight: 700,
  color: T.muted,
  letterSpacing: "0.02rem",
  textTransform: "uppercase",
  borderBottom: `0.0625rem solid ${T.border}`,
  background: T.bg,
  py: 1.25,
  whiteSpace: "nowrap",
};

const artefactTableCellSx = {
  fontSize: "0.9125rem",
  color: T.text,
  borderBottom: `0.0625rem solid ${T.border}`,
  py: 1.25,
  verticalAlign: "middle",
  overflow: "hidden",
};

const ArtefactTableRow = ({ artefact, s2dStoryNo, storyId, generatedOn }) => {
  const config = fileTypeConfig[artefact.type] || {
    color: "blue",
    Icon: InsertDriveFileOutlinedIcon,
  };
  const FileIcon = config.Icon;
  const [downloading, setDownloading] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [previewFile, setPreviewFile] = useState(null);

  // Cache the data so we don't always call the API
  const cachedFileRef = useRef(null);

  const getOrBuildFile = async () => {
    if (cachedFileRef.current) return cachedFileRef.current;
    const response = await getViewDetails(
      "",
      "",
      "",
      "",
      s2dStoryNo,
      artefact.step_order,
    );
    const file = buildArtefactFile(response, artefact.name, storyId);
    cachedFileRef.current = file;
    return file;
  };

  const handleDownload = async () => {
    try {
      setDownloading(true);
      const file = await getOrBuildFile();
      triggerBlobDownload(file, file.name);
    } catch (err) {
      console.error("Download failed:", err);
      showAlert(err.message || "Download failed. Please try again.");
    } finally {
      setDownloading(false);
    }
  };

  const handlePreview = async () => {
    try {
      setPreviewing(true);
      const file = await getOrBuildFile();
      setPreviewFile(file);
    } catch (err) {
      console.error("Preview failed:", err);
      showAlert(err.message || "Unable to preview this file.");
    } finally {
      setPreviewing(false);
    }
  };

  return (
    <>
      <TableRow
        sx={{
          "&:hover": { background: T.bg },
          "&:last-child td": { borderBottom: "none" },
        }}
      >
        <TableCell
          sx={{ ...artefactTableCellSx, fontWeight: 600, width: "40%" }}
        >
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 1.25,
              minWidth: 0,
              maxWidth: "100%",
            }}
          >
            <Box
              sx={{
                width: "2.125rem",
                height: "2.125rem",
                borderRadius: "0.5rem",
                background: colorMap[config.color]?.bg || T.blueBg,
                border: `0.0625rem solid ${colorMap[config.color]?.border || T.blueMid}`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              <FileIcon
                sx={{
                  fontSize: "1.1rem",
                  color: colorMap[config.color]?.color || T.blue,
                }}
              />
            </Box>
            <EllipsisWithTooltip
              sx={{
                fontSize: "0.9125rem",
                fontWeight: 600,
                color: T.text,
                flex: 1,
              }}
            >
              {artefact.name}
            </EllipsisWithTooltip>
          </Box>
        </TableCell>
        <TableCell sx={{ ...artefactTableCellSx, width: "18%" }}>
          <Tooltip title={artefact.type} enterDelay={300}>
            <Box sx={{ minWidth: 0, maxWidth: "100%", overflow: "hidden" }}>
              <Pill color={config.color}>{artefact.type}</Pill>
            </Box>
          </Tooltip>
        </TableCell>
        <TableCell
          sx={{
            ...artefactTableCellSx,
            color: T.muted,
            width: "27%",
          }}
        >
          <EllipsisWithTooltip sx={{ color: T.muted, fontSize: "0.9125rem" }}>
            {generatedOn || "—"}
          </EllipsisWithTooltip>
        </TableCell>
        <TableCell sx={{ ...artefactTableCellSx, width: "15%" }}>
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              justifyContent: "flex-end",
              gap: 0.75,
            }}
          >
            <Tooltip title="Preview">
              <span>
                <IconButton
                  size="small"
                  disabled={previewing}
                  onClick={handlePreview}
                  aria-label="Preview file"
                  sx={artefactActionIconSx}
                >
                  {previewing ? (
                    <CircularProgress size={14} sx={{ color: T.accent }} />
                  ) : (
                    <VisibilityOutlinedIcon sx={{ fontSize: "1.1rem" }} />
                  )}
                </IconButton>
              </span>
            </Tooltip>

            <Tooltip title="Download">
              <span>
                <IconButton
                  size="small"
                  disabled={downloading}
                  onClick={handleDownload}
                  aria-label="Download file"
                  sx={artefactActionIconSx}
                >
                  {downloading ? (
                    <CircularProgress size={14} sx={{ color: T.accent }} />
                  ) : (
                    <DownloadOutlinedIcon sx={{ fontSize: "1.1rem" }} />
                  )}
                </IconButton>
              </span>
            </Tooltip>
          </Box>
        </TableCell>
      </TableRow>

      <FilePreviewModal
        open={!!previewFile}
        file={previewFile}
        onClose={() => setPreviewFile(null)}
      />
    </>
  );
};

const Reports = ({ data = {}, s2d_story_sr_no, storyID }) => {
  const [artefactsExpanded, setArtefactsExpanded] = useState(true);
  const [isZipping, setIsZipping] = useState(false);

  const storyId = storyID || "—";
  const s2dStoryNo = s2d_story_sr_no;
  const stats = buildStats(data.dashboard);
  const artefacts = HARDCODED_ARTEFACTS;
  const artefactsGeneratedOn = formatCompletedAt(data.dashboard?.completed_at);

  const automatableStat = stats.find((s) => s.label === "Automatable");
  const testCaseStat = stats.find((s) => s.label === "Test Cases");
  const automatable = parseInt(automatableStat?.value) || 0;
  const totalTests = parseInt(testCaseStat?.value) || 0;
  const showAutomationBar = automatable > 0 && totalTests > 0;

  const handleDownloadAll = async () => {
    try {
      setIsZipping(true);
      const JSZip = (await import("jszip")).default;
      const zip = new JSZip();

      const [resp2, resp3, resp4] = await Promise.all([
        getViewDetails("", "", "", "", s2dStoryNo, 2),
        getViewDetails("", "", "", "", s2dStoryNo, 3),
        getViewDetails("", "", "", "", s2dStoryNo, 4),
      ]);

      // Test_Ideas.xlsx
      const ideasData = filterDownloadRows(resp2?.test_sc_excel_json);
      if (ideasData.length > 0) {
        const ws = buildIdeasSheet(ideasData, resp2?.tc_sc_column_details);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Test Ideas");
        const buf = XLSX.write(wb, { type: "array", bookType: "xlsx" });
        zip.file(buildArtefactFileName("Test_Ideas.xlsx", storyId), buf);
      }

      // Test_Cases.xlsx (3 tabs: Execution Planner, Test Cases, Reuse Traceability)
      const casesData = filterDownloadRows(resp3?.test_case_excel_json);
      if (casesData.length > 0) {
        const wb = buildTestCasesWorkbook(
          casesData,
          resp3?.test_case_column_details,
        );
        const buf = XLSX.write(wb, { type: "array", bookType: "xlsx" });
        zip.file(buildArtefactFileName("Test_Cases.xlsx", storyId), buf);
      }

      // BDD.json
      const jsonData = resp4?.bdd_resp_json_json_file;
      if (jsonData && typeof jsonData === "object") {
        zip.file(
          buildArtefactFileName("BDD.json", storyId),
          JSON.stringify(jsonData, null, 2),
        );
      }

      // BDD.feature
      const featureData = resp4?.bdd_resp_json_feature_file;
      if (featureData && typeof featureData === "string") {
        zip.file(buildArtefactFileName("BDD.feature", storyId), featureData);
      }

      if (Object.keys(zip.files).length === 0) {
        showAlert("No files to found");
        return;
      }

      const zipBlob = await zip.generateAsync({ type: "blob" });
      triggerBlobDownload(
        zipBlob,
        `${storyId || "artefacts"}_${buildTimestamp()}.zip`,
      );
    } catch (err) {
      console.error("ZIP download failed:", err);
      showAlert(err.message || "Download All failed. Please try again.");
    } finally {
      setIsZipping(false);
    }
  };

  return (
    <Box
      sx={{
        background: T.bg,
        p: 2,
        pb: 0,

        fontFamily: "'DM Sans', system-ui, sans-serif !important",
        "& *": { fontFamily: "'DM Sans', system-ui, sans-serif !important" },
      }}
    >
      {stats.length > 0 && (
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns:
              "repeat(auto-fit, minmax(min(100%, 12.5rem), 1fr))",
            gap: 1.25,
            mb: 2,
            alignItems: "stretch",
          }}
        >
          {stats.map((s) => (
            <StatCard
              key={s.label}
              label={s.label}
              value={s.value}
              breakdown={s.breakdown}
            />
          ))}

          <WorkflowStatusCard
            status={data.dashboard?.workflow_status}
            completedAt={data.dashboard?.completed_at}
          />
        </Box>
      )}

      <DashboardDistributionCards dashboard={data.dashboard || {}} />

      {artefacts.length > 0 && (
        <Card>
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
              <Box
                sx={{
                  width: "1.875rem",
                  // height: 30,
                  borderRadius: "0.5rem",
                  background: T.accentBg,
                  border: `0.0625rem solid ${T.accentMid}`,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <FolderZipOutlinedIcon
                  sx={{ fontSize: "1.1rem", color: T.accent }}
                />
              </Box>
              <Box>
                <Typography
                  sx={{ fontSize: "1rem", fontWeight: 700, color: T.text }}
                >
                  Artefacts Ready for Download
                </Typography>
                <Typography sx={{ fontSize: "0.7875rem", color: T.muted }}>
                  {artefacts.length} file{artefacts.length !== 1 ? "s" : ""}{" "}
                  generated
                </Typography>
              </Box>
            </Box>

            <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
              <IconButton
                size="small"
                onClick={() => setArtefactsExpanded((v) => !v)}
                sx={{ color: T.muted }}
              >
                {artefactsExpanded ? (
                  <ExpandLessOutlinedIcon sx={{ fontSize: "1.35rem" }} />
                ) : (
                  <ExpandMoreOutlinedIcon sx={{ fontSize: "1.35rem" }} />
                )}
              </IconButton>
            </Box>
          </Box>

          <Collapse in={artefactsExpanded}>
            <Divider sx={{ mb: 1, borderColor: T.border }} />
            <TableContainer>
              <Table
                size="small"
                aria-label="Artefacts ready for download"
                sx={{ tableLayout: "fixed", width: "100%" }}
              >
                <TableHead>
                  <TableRow>
                    <TableCell
                      sx={{ ...artefactTableHeaderCellSx, width: "40%" }}
                    >
                      File Name
                    </TableCell>
                    <TableCell
                      sx={{ ...artefactTableHeaderCellSx, width: "18%" }}
                    >
                      Type
                    </TableCell>
                    <TableCell
                      sx={{ ...artefactTableHeaderCellSx, width: "27%" }}
                    >
                      Generated On
                    </TableCell>
                    <TableCell
                      sx={{
                        ...artefactTableHeaderCellSx,
                        width: "15%",
                        textAlign: "right",
                      }}
                    >
                      Actions
                    </TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {artefacts.map((a, i) => (
                    <ArtefactTableRow
                      key={i}
                      artefact={a}
                      s2dStoryNo={s2dStoryNo}
                      storyId={storyId}
                      generatedOn={artefactsGeneratedOn}
                    />
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Collapse>
        </Card>
      )}

      <Box
        sx={{
          position: "sticky",
          bottom: 0,
          display: "flex",
          justifyContent: "flex-end",
          alignItems: "center",
          gap: 1.5,
          pt: 2,
          pb: 1,
          background: T.bg,
          zIndex: 10,
          borderTop: `0.0625rem solid ${T.border}`,
        }}
      >
        {artefacts.length > 0 && (
          <Button
            variant="text"
            disabled={isZipping}
            onClick={handleDownloadAll}
            startIcon={<FolderZipOutlinedIcon sx={{ fontSize: "1.1rem" }} />}
            sx={{
              pr: 2,
              backgroundColor: isZipping ? "#d1d5db" : "success.main",
              color: isZipping ? "#6b7280" : "white",
              "&:hover": {
                backgroundColor: isZipping ? "#d1d5db" : "#3ea363",
              },
            }}
          >
            {isZipping ? "Building ZIP…" : "Download All (ZIP)"}
          </Button>
        )}
      </Box>
    </Box>
  );
};

export default Reports;
