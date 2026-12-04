import React, { useState, useMemo } from "react";
import {
  Box,
  Typography,
  Card as MuiCard,
  Tabs,
  Tab,
  Chip,
  Button,
  Tooltip,
  Dialog,
  Accordion,
  AccordionSummary,
  AccordionDetails,
} from "@mui/material";
import SummarizeOutlinedIcon from "@mui/icons-material/SummarizeOutlined";
import LightbulbOutlinedIcon from "@mui/icons-material/LightbulbOutlined";
import AnalyticsOutlinedIcon from "@mui/icons-material/AnalyticsOutlined";
import CheckCircleOutlineIcon from "@mui/icons-material/CheckCircleOutline";
import AssignmentTurnedInOutlinedIcon from "@mui/icons-material/AssignmentTurnedInOutlined";
import AccountTreeOutlinedIcon from "@mui/icons-material/AccountTreeOutlined";
import SecurityOutlinedIcon from "@mui/icons-material/SecurityOutlined";
import BusinessCenterOutlinedIcon from "@mui/icons-material/BusinessCenterOutlined";
import PlayArrowOutlinedIcon from "@mui/icons-material/PlayArrowOutlined";
import HourglassTopIcon from "@mui/icons-material/HourglassTop";
import RagEvalScoreRow from "../../../Chat AI/RagEvalScoreRow";

import ChecklistOutlinedIcon from "@mui/icons-material/ChecklistOutlined";
import ClassOutlinedIcon from "@mui/icons-material/ClassOutlined";
import ClearAllOutlinedIcon from "@mui/icons-material/ClearAllOutlined";

import { extractObservationData } from "../../Agent Response/formatAgentResponse";

import AnswerInsightsModal from "../../../Chat AI V2/AnswerInsightsModal";
import { getKBFabricInsights,saveSkipUplift } from "../s2dService";
import CircularProgress from "@mui/material/CircularProgress";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import ConfidenceTrigger from "../Evaluation Report/ConfidenceTrigger";
import EvaluationReport from "../Evaluation Report/EvaluationReport";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import ScorecardDetails from "../S2DScorer/ScorecardDetails";

const EVAL_FLAG = import.meta.env.VITE_SHOW_EVAL_S2D?.trim() === "true";

// ─── Design tokens ────────────────────────────────────────────────────────────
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
  green: "#059669",
  greenBg: "#ECFDF5",
  red: "#DC2626",
  redBg: "#FEF2F2",
  amber: "#D97706",
  amberBg: "#FFFBEB",
  blue: "#2563EB",
  blueBg: "#EFF6FF",
  navy: "#1E1B4B",
};
// ─── Shared primitives ────────────────────────────────────────────────────────
const Card = ({ children, highlight, style }) => (
  <MuiCard
    sx={{
      p: 2,
      borderRadius: "0.725rem",
      background: T.surface,
      border: `0.0625rem solid ${highlight || T.border}`,
      boxShadow: "0 0.0625rem 0.225rem rgba(0,0,0,0.05)",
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
      letterSpacing: "0.13125rem",
      ...style,
    }}
  >
    {children}
  </Typography>
);

const Pill = ({ children, color, maxHeight = "auto" }) => {
  const map = {
    green: { color: T.green, bg: T.greenBg },
    amber: { color: T.amber, bg: "#fff7ed" },
    blue: { color: T.blue, bg: "#eff6ff" },
    error: { color: T.red, bg: T.redBg },
  };
  const c = map[color] || map.amber;
  return (
    <Box
      sx={{
        marginTop: "0.2875rem",
        maxHeight: maxHeight,
        fontSize: "0.7875rem",
        px: 1.2,
        py: 0.5,
        borderRadius: "0.475rem",
        background: c.bg,
        border: `0.0625rem solid ${c.color}`,
        color: c.color,
        fontWeight: 600,
        display: "inline-flex",
        alignItems: "center",
        whiteSpace: "nowrap",
        flexShrink: 0,
      }}
    >
      {children}
    </Box>
  );
};

const SectionHeader = ({ icon, label, color }) => (
  <Box sx={{ display: "flex", gap: 1, alignItems: "center", mb: 1.5 }}>
    {React.cloneElement(icon, {
      sx: { color: color || T.amber, fontSize: "1.35rem" },
    })}
    <Typography sx={{ fontWeight: 700, fontSize: "1rem" }}>{label}</Typography>
  </Box>
);

const statusChipBaseSx = {
  height: "auto",
  minHeight: "1.6rem",
  maxWidth: "100%",
  borderRadius: "0.85rem",
  py: 0.35,
  "& .MuiChip-label": {
    display: "block",
    whiteSpace: "normal",
    wordBreak: "break-word",
    overflow: "visible",
    textOverflow: "clip",
    lineHeight: 1.3,
    py: 0.25,
  },
  "& .MuiChip-icon": {
    marginLeft: "0.35rem",
    flexShrink: 0,
    alignSelf: "center",
  },
};

const formatKey = (key) => key.charAt(0).toUpperCase() + key.slice(1);

const toCamelCase = (value) => {
  if (!value || typeof value !== "string") return value;
  if (value === "No Value Found" || value === "-") return value;
  return value.charAt(0).toUpperCase() + value.slice(1).toLowerCase();
};

// ─── Data mapper ──────────────────────────────────────────────────────────────
const mapApiToUi = (api = {}) => {
  const d = api.data || api;
  return {
    summary: d.summary || [],
    evalData: d.evalData || {},
    issueId: d.issue_id || d.issueId || "",
    title: d.title || d.userStoryTitle || "",
    description: d.description || d.userStoryDescription || "",
    acceptanceCriteria: d.acceptanceCriteria || [],
    businessValue: d.businessValue || "",
    dor: d.dor || [],
    dod: d.dod || [],
    sia: d.sia || {},
    nfrs: d.nfrs || [],
    criticalVal: d.critical_validations || [],
    dependencies: d.dependencies || [],
    edgeCases: d.edge_cases || [],

    investData: {
      verdict:
        d.scorecard_response?.invest?.verdict ||
        d.scorecard_response?.investScorecard?.verdict ||
        "No Value Found",
      passed: (() => {
        const sc =
          d.scorecard_response?.invest ||
          d.scorecard_response?.investScorecard ||
          {};
        const entries = Object.entries(sc).filter(([k]) => k !== "verdict");
        if (!entries.length) return "No Value Found";
        const passing = entries.filter(
          ([, v]) => v?.verdict === "COMPLIANT",
        ).length;
        return `${passing} / ${entries.length} principles passed`;
      })(),
      rows: Object.entries(
        d.scorecard_response?.invest ||
          d.scorecard_response?.investScorecard ||
          {},
      )
        .filter(([k]) => k !== "verdict")
        .map(([key, val]) => ({
          principle: formatKey(key),
          evidence: val?.observation || "-",
          verdict: val?.verdict || "-",
        })),
    },

    isoData: {
      score:
        d.scorecard_response?.iso?.overall_level ||
        d.scorecard_response?.iso?.overallLevel ||
        d.scorecard_response?.isoScorecard?.overallLevel ||
        "No ISO Score Found",
      rows: Object.entries(
        d.scorecard_response?.iso || d.scorecard_response?.isoScorecard || {},
      )
        .filter(([k]) => k !== "overall_level" && k !== "overallLevel")
        .map(([key, val]) => ({
          dimension: formatKey(key),
          score: val?.level || 0,
          obs: val?.observation || "",
        })),
      passed: `${
        d.scorecard_response?.iso &&
        Object.keys(d.scorecard_response?.iso).length > 0
          ? `${
              Object.entries(d.scorecard_response?.iso).filter(
                ([key, val]) =>
                  key !== "overallLevel" &&
                  (val?.level === "Managed" || val?.level === "Optimized"),
              ).length
            } / 7 principles passed`
          : "No Value Found"
      }`,
    },

    istqbData: {
      overallLevel:
        d?.scorecard_response?.istqb?.overall_level || "No Value Found",
      passed: `${
        d?.scorecard_response?.istqb &&
        Object.keys(d.scorecard_response?.istqb).length > 0
          ? `${
              Object.entries(d.scorecard_response?.istqb).filter(
                ([key, val]) =>
                  key !== "overallLevel" &&
                  key !== "overall_level" &&
                  val?.level === "Acceptable",
              ).length
            } / 6 principles passed`
          : "No Value Found"
      }`,
      rows: Object.entries(d?.scorecard_response?.istqb || {})
        .filter(([key]) => key !== "overallLevel" && key !== "overall_level")
        .map(([key, val]) => ({
          principle: formatKey(key),
          evidence: val?.observation || "-",
          level: val?.level || "-",
        })),
    },

    recommendations: {
      invest: d.investRecommendations || [],
      iso: d.isoRecommendations || [],
    },
  };
};

// ─── Tab styles ───────────────────────────────────────────────────────────────
const tabsSx = {
  borderBottom: `0.0625rem solid ${T.border}`,
  minHeight: "unset",
  mb: 2,
  p: 0,
  "& .MuiTabs-indicator": { display: "none" },
  "& .MuiTab-root": {
    minHeight: "2.35rem",
    color: "#666",
    position: "relative",
    borderRadius: "0.6rem 0.6rem 0 0",
    transition: "all 0.2s ease",
    zIndex: 1,
    px: 2,
    margin: 1,
    fontSize: "0.975rem",
  },
  "& .Mui-selected": {
    backgroundColor: "#f3f4f6",
    color: "#000 !important",
    fontWeight: 700,
    borderRadius: "0.475rem 0.475rem 0 0",
    margin: 1,
  },
  "& .MuiTab-root:not(:last-of-type)::after": {
    content: '"|"',
    position: "absolute",
    right: "-0.0625rem",
    top: "50%",
    transform: "translateY(-50%)",
    color: "#cbd5e1",
    fontSize: "0.975rem",
    fontWeight: 400,
    zIndex: 3,
  },
};

// ─── Main component ───────────────────────────────────────────────────────────
const EnrichmentResponse = ({ apiResponse, updateStatus ,isEnrichmentSkipUpliftAllowed,s2dStorySrNo}) => {
  const [tab, setTab] = useState("");
  const [isRefining, setIsRefining] = useState(false);
  const [insightModal, setInsightModal] = useState({
    open: false,
    data: null,
  });
  const [isInsightLoading, setIsInsightLoading] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportData, setReportData] = useState();
  const [expanded, setExpanded] = useState(false);

  const handleClick = async() => {


     try {
      const response = await saveSkipUplift({
        s2dStorySrNo: s2dStorySrNo,
        skipUplift: false,
        currentStepOrder: 1,
      });
  
      if (response) {
           updateStatus(2, "pending");
      }
    } catch (err) {
      console.error("Skip uplift failed:", err);
    }
  };

  const handleSkipUplift = async () => {
    try {
      const response = await saveSkipUplift({
        s2dStorySrNo: s2dStorySrNo,
        skipUplift: true,
        currentStepOrder: 1,
      });
  
      if (response) {
        updateStatus(1, "skipped",true);
      }
    } catch (err) {
      console.error("Skip uplift failed:", err);
    }
  };

  const mapped = useMemo(() => {
    if (!apiResponse) return null;
    if (
      apiResponse?.data?.scorecard_response?.invest &&
      Object.keys(apiResponse?.data?.scorecard_response?.invest || {}).length >
        0
    ) {
      setTab("invest");
    } else if (
      apiResponse?.data?.scorecard_response?.iso &&
      Object.keys(apiResponse?.data?.scorecard_response?.iso || {}).length > 0
    ) {
      setTab("iso");
    } else if (
      apiResponse?.data?.scorecard_response?.istqb &&
      Object.keys(apiResponse?.data?.scorecard_response?.istqb || {}).length > 0
    ) {
      setTab("istqb");
    }
    return mapApiToUi(apiResponse);
  }, [apiResponse]);

  const tracabilityRows = Array.isArray(
    apiResponse?.data?.traceability_response?.tracabilitySummary,
  )
    ? apiResponse.data.traceability_response.tracabilitySummary
    : [];

  console.log(apiResponse);
  const getTracabilityStatusStyle = (status) => {
    switch (status) {
      case "Fully Addressed":
        return {
          dot: T.green,
          color: T.green,
          bg: T.greenBg,
          border: T.green,
          borderStyle: "solid",
        };
      case "Partially Addressed":
        return {
          dot: T.amber,
          color: T.amber,
          bg: T.amberBg,
          border: T.amber,
          borderStyle: "solid",
        };
      case "Not Addressed":
        return {
          dot: T.red,
          color: T.red,
          bg: T.redBg,
          border: T.red,
          borderStyle: "solid",
        };
      default:
        return {
          dot: null,
          color: "text.secondary",
          bg: "transparent",
          border: "rgba(0,0,0,0.2)",
          borderStyle: "dashed",
        };
    }
  };

  if (!mapped) {
    return (
      <Box
        sx={{
          height: "40vh",
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
        }}
      >
        <Typography sx={{ fontWeight: 600, color: T.muted }}>
          Loading enrichment...
        </Typography>
      </Box>
    );
  }

  const {
    summary,
    evalData,
    issueId,
    title,
    description,
    acceptanceCriteria,
    businessValue,
    dor,
    dod,
    sia,
    nfrs,
    investData,
    isoData,
    istqbData,
    criticalVal,
    dependencies,
    edgeCases,
  } = mapped;

  const nfrStatusColor = (status) => {
    if (status === "INFERRED") return T.amber;
    if (status === "EXPLICIT") return T.green;
    return T.muted;
  };
  const DEFAULT_VISIBLE_COUNT = 2;
  const showTraces = apiResponse?.data?.show_traces === true;
  const hasMore =
    (showTraces && tracabilityRows.length > 0) ||
    (Array.isArray(summary) && summary.length > DEFAULT_VISIBLE_COUNT);
  const visibleSummary =
    Array.isArray(summary) && !expanded
      ? summary.slice(0, DEFAULT_VISIBLE_COUNT)
      : summary;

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
      {/* ── 1. Summary & Insights ── */}
      <Box sx={{ mb: 2 }}>
        <Card style={{ borderLeft: `0.0625rem solid ${T.green}`, pt: 2 }}>
          <Box
            sx={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <Box sx={{ display: "flex", gap: 1 }}>
              <SummarizeOutlinedIcon sx={{ color: T.green }} />
              <Typography sx={{ fontSize: "1rem", fontWeight: 700, mb: 1 }}>
                Summary and Insights
              </Typography>
            </Box>

            <Box sx={{ display: "flex" }}>
              {EVAL_FLAG && (
                <Tooltip
                  arrow
                  placement="right"
                  componentsProps={{
                    tooltip: {
                      sx: {
                        backgroundColor: "transparent",
                        p: 0,
                      },
                    },
                  }}
                  title="Evaluation Report"
                >
                  <ConfidenceTrigger
                    eval_id={apiResponse?.eval_id}
                    setReportData={setReportData}
                    setReportOpen={setReportOpen}
                  />
                </Tooltip>
              )}

              {isInsightLoading ? (
                <CircularProgress
                  size={18}
                  thickness={5}
                  sx={{
                    ml: 1,
                    "& .MuiCircularProgress-circle": {
                      stroke: T.green,
                    },
                  }}
                />
              ) : (
                <InfoOutlinedIcon
                  sx={{ color: T.green }}
                  className="cursor-pointer"
                  onClick={() => {
                    try {
                      setIsInsightLoading(true);

                      setInsightModal({
                        open: true,
                        data:
                          Array.isArray(apiResponse?.insight_ids) &&
                          apiResponse.insight_ids.length > 0
                            ? apiResponse.insight_ids
                            : [],
                      });
                    } catch (error) {
                      console.error(
                        "Failed to fetch KB Fabric insights:",
                        error,
                      );
                    } finally {
                      setIsInsightLoading(false);
                    }
                  }}
                />
              )}
            </Box>
          </Box>

          {visibleSummary.map((p, i) => (
            <Typography key={i} sx={{ fontSize: "0.9125rem", mb: 0.5 }}>
              <span style={{ color: T.green, marginRight: 6 }}>•</span>
              {p}
            </Typography>
          ))}

          {expanded && showTraces && tracabilityRows.length > 0 && (
            <Box sx={{ mt: 2 }}>
              <Box sx={{ px: 2 }}>
                <table
                  className="table"
                  style={{
                    width: "100%",
                    borderCollapse: "collapse",
                    border: `0.0625rem solid ${T.border}`,
                  }}
                >
                  <thead>
                    <tr>
                      <th
                        style={{
                          width: "40vw",
                          border: `0.0625rem solid ${T.border}`,
                          padding: "0.6rem 0.85rem",
                          textAlign: "left",
                          backgroundColor: "#f9fafb",
                          verticalAlign: "middle",
                        }}
                      >
                        Assessment Recommendations(Previous Step)
                      </th>
                      <th
                        style={{
                          width: "20vw",
                          border: `0.0625rem solid ${T.border}`,
                          padding: "0.6rem 0.85rem",
                          textAlign: "left",
                          backgroundColor: "#f9fafb",
                          verticalAlign: "middle",
                        }}
                      >
                        Status
                      </th>
                      <th
                        style={{
                          width: "40vw",
                          border: `0.0625rem solid ${T.border}`,
                          padding: "0.6rem 0.85rem",
                          textAlign: "left",
                          backgroundColor: "#f9fafb",
                          verticalAlign: "middle",
                        }}
                      >
                        Evidence
                      </th>
                    </tr>
                  </thead>

                  <tbody>
                    {tracabilityRows.length > 0 ? (
                      tracabilityRows.map((row, index) => {
                        const statusStyle = getTracabilityStatusStyle(
                          row.status,
                        );

                        return (
                          <tr key={index}>
                            <td
                              style={{
                                verticalAlign: "middle",
                                border: `0.0625rem solid ${T.border}`,
                                padding: "0.6rem 0.85rem",
                              }}
                            >
                              {row.recommendation}
                            </td>

                            <td
                              style={{
                                verticalAlign: "middle",
                                border: `0.0625rem solid ${T.border}`,
                                padding: "0.6rem 0.85rem",
                              }}
                            >
                              <Chip
                                label={row.status}
                                size="small"
                                variant="outlined"
                                icon={
                                  statusStyle.dot && (
                                    <span
                                      style={{
                                        width: 8,
                                        height: 8,
                                        borderRadius: "50%",
                                        backgroundColor: statusStyle.dot,
                                      }}
                                    />
                                  )
                                }
                                sx={{
                                  fontWeight: 500,
                                  color: statusStyle.color,
                                  backgroundColor: statusStyle.bg,
                                  borderColor: statusStyle.border,
                                  borderStyle: statusStyle.borderStyle,
                                  "& .MuiChip-icon": { marginLeft: "0.35rem" },
                                }}
                              />
                            </td>

                            <td
                              className="scorerObservation"
                              style={{
                                wordBreak: "break-word",
                                border: `0.0625rem solid ${T.border}`,
                                padding: "0.6rem 0.85rem",
                              }}
                            >
                              {row.evidence}
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td
                          colSpan={3}
                          style={{
                            border: `0.0625rem solid ${T.border}`,
                            padding: "0.6rem 0.85rem",
                            textAlign: "center",
                          }}
                        >
                          No Data Found
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </Box>
            </Box>
          )}

          {hasMore && (
            <Typography
              onClick={() => setExpanded((prev) => !prev)}
              sx={{
                fontSize: "0.9125rem",
                fontWeight: 600,
                color: T.green,
                cursor: "pointer",
                mt: 0.5,
                display: "inline-block",
              }}
            >
              {expanded ? "See less" : "See more"}
            </Typography>
          )}
        </Card>
      </Box>

      {/* ── 2. Issue Details card ── */}
      {(issueId || title || description) && (
        <Box sx={{ mb: 2 }}>
          <Card>
            <Box
              sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1.5 }}
            >
              <Pill color="blue">{issueId || "—"}</Pill>
              <Typography sx={{ fontWeight: 700, fontSize: "0.9125rem" }}>
                {title}
              </Typography>
            </Box>
            {description && (
              <Typography
                sx={{
                  fontSize: "0.9125rem",
                  color: T.muted,
                  lineHeight: 1.7,
                  borderTop: `0.0625rem solid ${T.border}`,
                  pt: 1.5,
                  mt: 1,
                }}
              >
                {description}
              </Typography>
            )}
          </Card>
        </Box>
      )}

      {/* ── 3. Acceptance Criteria ── */}
      {acceptanceCriteria.length > 0 && (
        <Box sx={{ mb: 2 }}>
          <Card>
            <SectionHeader
              icon={<CheckCircleOutlineIcon />}
              label="Acceptance Criteria"
              color={T.green}
            />

            {acceptanceCriteria.map((item, i) => (
              <Box
                key={i}
                data-ac-id={item.id}
                sx={{
                  mb: 1,
                  p: 1.5,
                  border: `0.0625rem solid ${T.border}`,
                  borderRadius: "0.6rem",
                  background: T.bg,
                }}
              >
                <Box sx={{ display: "flex", gap: 1 }}>
                  <Pill color="green" maxHeight="fit-content">
                    {item.id}
                  </Pill>
                  <Typography sx={{ fontSize: "0.9125rem", lineHeight: 1.7 }}>
                    {item.text}
                  </Typography>
                </Box>
              </Box>
            ))}
          </Card>
        </Box>
      )}

      {/* ── 4. High Level System Impact Analysis ── */}
      {Object.keys(sia).length > 0 && (
        <Box sx={{ mb: 2 }}>
          <Card>
            <SectionHeader
              icon={<AccountTreeOutlinedIcon />}
              label="High Level System Impact Analysis"
              color={T.blue}
            />
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(13.85rem, 1fr))",
                gap: 1.5,
              }}
            >
              {Object.entries(sia).map(([section, values]) => (
                <Box
                  key={section}
                  sx={{
                    p: 1.5,
                    border: `0.0625rem solid ${T.border}`,
                    borderRadius: "0.6rem",
                    background: "#fff",
                    boxShadow:
                      "0 0.0625rem 0.125rem rgba(16, 24, 40, 0.04), 0 0.35rem 0.85rem rgba(16, 24, 40, 0.08)",
                    transition: "all 0.2s ease",
                    "&:hover": {
                      boxShadow:
                        "0 0.225rem 0.25rem rgba(16, 24, 40, 0.06), 0 0.6rem 1.35rem rgba(16, 24, 40, 0.12)",
                      transform: "translateY(-0.0625rem)",
                    },
                  }}
                >
                  <Typography
                    sx={{ fontSize: "0.85rem", fontWeight: 700, mb: 1 }}
                  >
                    {formatKey(section)}
                  </Typography>
                  {(Array.isArray(values) ? values : values ? [values] : [])
                    .length > 0 ? (
                    (Array.isArray(values) ? values : [values]).map(
                      (item, idx) => (
                        <Typography
                          key={idx}
                          sx={{ fontSize: "0.9125rem", mb: 0.5 }}
                        >
                          <span style={{ color: T.amber, marginRight: 6 }}>
                            •
                          </span>
                          {item}
                        </Typography>
                      ),
                    )
                  ) : (
                    <Typography sx={{ fontSize: "0.9125rem", color: T.muted }}>
                      No Data
                    </Typography>
                  )}
                </Box>
              ))}
            </Box>
          </Card>
        </Box>
      )}

      {/* ── 5.   Critical Validations, Edge Cases and Dependencies ── */}
      {(criticalVal.length > 0 ||
        edgeCases.length > 0 ||
        dependencies.length > 0) && (
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr 1fr",
            gap: 2,
            mb: 2,
          }}
        >
          <Card highlight={T.blue}>
            <SectionHeader
              icon={<ChecklistOutlinedIcon />}
              label="Critical Validations"
              color={T.blue}
            />
            {criticalVal.length > 0 ? (
              criticalVal.map((item, i) => (
                <Typography key={i} sx={{ fontSize: "0.9125rem", mb: 0.5 }}>
                  <span style={{ color: T.blue, marginRight: 6 }}>•</span>
                  {item}
                </Typography>
              ))
            ) : (
              <Typography sx={{ fontSize: "0.9125rem", color: T.muted, pl: 2 }}>
                No Data
              </Typography>
            )}
          </Card>

          <Card highlight={T.green}>
            <SectionHeader
              icon={<ClearAllOutlinedIcon />}
              label="Edge cases"
              color={T.green}
            />
            {edgeCases.length > 0 ? (
              edgeCases.map((item, i) => (
                <Typography key={i} sx={{ fontSize: "0.9125rem", mb: 0.5 }}>
                  <span style={{ color: T.green, marginRight: 6 }}>•</span>
                  {item}
                </Typography>
              ))
            ) : (
              <Typography sx={{ fontSize: "0.9125rem", color: T.muted, pl: 2 }}>
                No Data
              </Typography>
            )}
          </Card>

          <Card highlight={T.blue}>
            <SectionHeader
              icon={<ClassOutlinedIcon />}
              label="Dependencies"
              color={T.blue}
            />
            {dependencies.length > 0 ? (
              dependencies.map((item, i) => (
                <Typography key={i} sx={{ fontSize: "0.9125rem", mb: 0.5 }}>
                  <span style={{ color: T.blue, marginRight: 6 }}>•</span>
                  {item}
                </Typography>
              ))
            ) : (
              <Typography sx={{ fontSize: "0.9125rem", color: T.muted, pl: 2 }}>
                No Data
              </Typography>
            )}
          </Card>
        </Box>
      )}

      {/* ── 6. NFRs ── */}
      {nfrs.length > 0 && (
        <Box sx={{ mb: 2 }}>
          <Card>
            <SectionHeader
              icon={<SecurityOutlinedIcon />}
              label="Non-Functional Requirements"
              color={T.amber}
            />
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr>
                  {[
                    "ID",
                    "Category",
                    "Description",
                    "Status",
                    "Review_status",
                    "Rationale",
                  ].map((h) => (
                    <th
                      key={h}
                      style={{
                        textAlign: "left",
                        padding: "0.6rem 0.725rem",
                        fontSize: "0.7875rem",
                        fontWeight: 700,
                        color: T.muted,
                        letterSpacing: "0.13125rem",
                        borderBottom: `0.0625rem solid ${T.border}`,
                      }}
                    >
                      {h.toUpperCase()}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {nfrs.map((nfr, i) => (
                  <tr key={i}>
                    <td
                      style={{
                        padding: "0.6625rem 0.725rem",
                        fontSize: "0.85rem",
                        fontWeight: 600,
                        borderBottom: `0.0625rem solid ${T.border}`,
                        whiteSpace: "nowrap",
                        color: T.text,
                      }}
                    >
                      {nfr.id}
                    </td>
                    <td
                      style={{
                        padding: "0.6625rem 0.725rem",
                        fontSize: "0.85rem",
                        borderBottom: `0.0625rem solid ${T.border}`,
                        lineHeight: 1.6,
                      }}
                    >
                      {nfr.category}
                    </td>
                    <td
                      style={{
                        padding: "0.6625rem 0.725rem",
                        fontSize: "0.85rem",
                        borderBottom: `0.0625rem solid ${T.border}`,
                        lineHeight: 1.6,
                      }}
                    >
                      {nfr.description}
                    </td>
                    <td
                      style={{
                        padding: "0.6625rem 0.725rem",
                        borderBottom: `0.0625rem solid ${T.border}`,
                      }}
                    >
                      <Box
                        sx={{
                          display: "inline-flex",
                          px: 1,
                          py: 0.3,
                          borderRadius: "0.475rem",
                          fontSize: "0.7875rem",
                          fontWeight: 600,
                          color: nfrStatusColor(nfr.status),
                          background:
                            nfr.status === "INFERRED"
                              ? "#fff7ed"
                              : nfr.status === "EXPLICIT"
                                ? T.greenBg
                                : "#f3f4f6",
                          border: `0.0625rem solid ${nfrStatusColor(nfr.status)}`,
                        }}
                      >
                        {nfr.status}
                      </Box>
                    </td>
                    {/* <td style={{ padding: "0.6625rem 0.725rem", fontSize: "0.9125rem", borderBottom: `0.0625rem solid ${T.border}`, lineHeight: 1.6 }}>
                                            
                                        </td> */}
                    <td
                      style={{
                        padding: "0.6625rem 0.725rem",
                        fontSize: "0.85rem",
                        borderBottom: `0.0625rem solid ${T.border}`,
                        lineHeight: 1.5,
                      }}
                    >
                      {nfr.review_status}
                    </td>
                    <td
                      style={{
                        padding: "0.6625rem 0.725rem",
                        fontSize: "0.85rem",
                        borderBottom: `0.0625rem solid ${T.border}`,
                        lineHeight: 1.5,
                      }}
                    >
                      {nfr.rationale}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </Box>
      )}
      {/* ── 7. DOR | DOD ── */}
      {(dor.length > 0 || dod.length > 0) && (
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 2,
            mb: 2,
          }}
        >
          <Card highlight={T.blue}>
            <SectionHeader
              icon={<AssignmentTurnedInOutlinedIcon />}
              label="Definition of Ready"
              color={T.blue}
            />
            {dor.length > 0 ? (
              dor.map((item, i) => (
                <Typography key={i} sx={{ fontSize: "0.9125rem", mb: 0.5 }}>
                  <span style={{ color: T.blue, marginRight: 6 }}>•</span>
                  {item}
                </Typography>
              ))
            ) : (
              <Typography sx={{ fontSize: "0.9125rem", color: T.muted, pl: 2 }}>
                No Data
              </Typography>
            )}
          </Card>

          <Card highlight={T.green}>
            <SectionHeader
              icon={<AssignmentTurnedInOutlinedIcon />}
              label="Definition of Done"
              color={T.green}
            />
            {dod.length > 0 ? (
              dod.map((item, i) => (
                <Typography key={i} sx={{ fontSize: "0.9125rem", mb: 0.5 }}>
                  <span style={{ color: T.green, marginRight: 6 }}>•</span>
                  {item}
                </Typography>
              ))
            ) : (
              <Typography sx={{ fontSize: "0.9125rem", color: T.muted, pl: 2 }}>
                No Data
              </Typography>
            )}
          </Card>
        </Box>
      )}
      {/* ── 8. Business Value ── */}
      {businessValue && (
        <Box sx={{ mb: 2 }}>
          <Card highlight={T.green}>
            <SectionHeader
              icon={<BusinessCenterOutlinedIcon />}
              label="Business Value"
              color={T.green}
            />
            <Typography sx={{ fontSize: "0.9125rem", lineHeight: 1.7 }}>
              {businessValue}
            </Typography>
          </Card>
        </Box>
      )}

      {/* ── 9.  Tab ── */}
      {((apiResponse?.data?.scorecard_response?.invest &&
        Object.keys(apiResponse?.data?.scorecard_response?.invest || {})
          .length > 0) ||
        (apiResponse?.data?.scorecard_response?.iso &&
          Object.keys(apiResponse?.data?.scorecard_response?.iso || {}).length >
            0) ||
        (apiResponse?.data?.scorecard_response?.istqb &&
          Object.keys(apiResponse?.data?.scorecard_response?.istqb || {})
            .length > 0)) && (
        <Accordion
          defaultExpanded={false}
          elevation={0}
          sx={{
            border: `0.0625rem solid ${T.border}`,
            borderRadius: "0.6rem",
            overflow: "hidden",
            "&:before": {
              display: "none",
            },
          }}
        >
          <AccordionSummary
            expandIcon={<ExpandMoreIcon />}
            sx={{
              "& .MuiAccordionSummary-content": {
                margin: "0.85rem 0",
              },
            }}
          >
            <Typography fontWeight={700}>Re-Evaluated Score Card</Typography>
          </AccordionSummary>

          <AccordionDetails sx={{ p: 0 }}>
            <Card
              elevation={0}
              sx={{
                border: "none",
                boxShadow: "none",
              }}
            >
              <Tabs
                value={tab}
                onChange={(e, val) => setTab(val)}
                sx={{
                  borderBottom: `0.0625rem solid ${T.border}`,
                  minHeight: "unset",
                  mb: 2,
                  p: 0,

                  "& .MuiTabs-indicator": {
                    display: "none",
                  },

                  "& .MuiTab-root": {
                    minHeight: "2.35rem",
                    color: "#666",
                    position: "relative",
                    borderRadius: "0.6rem 0.6rem 0 0",
                    transition: "all 0.2s ease",
                    zIndex: 1,
                    px: 2,
                    margin: 1,
                    fontSize: "0.975rem",
                  },

                  "& .Mui-selected": {
                    backgroundColor: "#f3f4f6",
                    color: "#000 !important",
                    fontWeight: 700,
                    borderRadius: "0.475rem 0.475rem 0 0",
                    margin: 1,
                  },

                  "& .MuiTab-root:not(:last-of-type)::after": {
                    content: '"|"',
                    position: "absolute",
                    right: "-0.0625rem",
                    top: "50%",
                    transform: "translateY(-50%)",
                    color: "#cbd5e1",
                    fontSize: "0.975rem",
                    fontWeight: 400,
                    zIndex: 3,
                  },
                }}
              >
                {apiResponse?.data?.scorecard_response?.invest &&
                  Object.keys(
                    apiResponse?.data?.scorecard_response?.invest || {},
                  ).length > 0 && (
                    <Tab
                      value="invest"
                      label={
                        <Box
                          sx={{ display: "flex", alignItems: "center", gap: 1 }}
                        >
                          <LightbulbOutlinedIcon
                            sx={{ color: T.amber, fontSize: "1.225rem" }}
                          />
                          <span
                            style={{ fontSize: "0.7875rem", fontWeight: 700 }}
                          >
                            INVEST Scorecard
                          </span>
                        </Box>
                      }
                    />
                  )}
                {apiResponse?.data?.scorecard_response?.iso &&
                  Object.keys(apiResponse?.data?.scorecard_response?.iso || {})
                    .length > 0 && (
                    <Tab
                      value="iso"
                      label={
                        <Box
                          sx={{ display: "flex", alignItems: "center", gap: 1 }}
                        >
                          <AnalyticsOutlinedIcon
                            sx={{ color: T.blue, fontSize: "1.225rem" }}
                          />
                          <span
                            style={{ fontSize: "0.7875rem", fontWeight: 700 }}
                          >
                            ISO Scorecard
                          </span>
                        </Box>
                      }
                    />
                  )}

                {apiResponse?.data?.scorecard_response?.istqb &&
                  Object.keys(
                    apiResponse?.data?.scorecard_response?.istqb || {},
                  ).length > 0 && (
                    <Tab
                      value="istqb"
                      label={
                        <Box
                          sx={{ display: "flex", alignItems: "center", gap: 1 }}
                        >
                          <AnalyticsOutlinedIcon
                            sx={{ color: T.blue, fontSize: "1.225rem" }}
                          />
                          <span
                            style={{ fontSize: "0.7875rem", fontWeight: 700 }}
                          >
                            ISTQB Scorecard
                          </span>
                        </Box>
                      }
                    />
                  )}
              </Tabs>

              {tab === "invest" && (
                <Box>
                  <Box
                    sx={{
                      display: "flex",
                      gap: 1,
                      p: 1,
                      background: T.greenBg,
                      borderRadius: "0.6rem",
                      mb: 2,
                      alignItems: "center",
                    }}
                  >
                    <Label style={{ margin: 0 }}>Overall Verdict</Label>
                    <Pill
                      color={
                        investData.verdict === "COMPLIANT" ? "green" : "amber"
                      }
                    >
                      {investData.passed !== "No Value Found" && `✓`}{" "}
                      {investData.passed}
                    </Pill>
                    <ScorecardDetails
                      rowsName="invest"
                      columns={["Dimension", "Score Definition"]}
                    />
                  </Box>

                  <table
                    className="table"
                    style={{ width: "100%", fontSize: "0.975rem" }}
                  >
                    <thead>
                      <tr>
                        <th style={{ width: "18%", fontSize: "0.975rem" }}>
                          Principle
                        </th>
                        <th style={{ width: "22%", fontSize: "0.975rem" }}>
                          Status
                        </th>
                        <th
                          style={{
                            width: "60%",
                            paddingLeft: "5%",
                            fontSize: "0.975rem",
                          }}
                        >
                          Observation
                        </th>
                      </tr>
                    </thead>

                    <tbody>
                      {Array.isArray(investData?.rows) &&
                      investData.rows.length > 0 ? (
                        [...(investData.rows || [])]
                          .sort((a, b) => {
                            const investOrder = [
                              "Independent",
                              "Negotiable",
                              "Valuable",
                              "Estimable",
                              "Small",
                              "Testable",
                            ];

                            return (
                              investOrder.findIndex(
                                (item) =>
                                  item.toLowerCase() ===
                                  a.principle?.toLowerCase(),
                              ) -
                              investOrder.findIndex(
                                (item) =>
                                  item.toLowerCase() ===
                                  b.principle?.toLowerCase(),
                              )
                            );
                          })
                          .map((row, index) => {
                            const parsed = extractObservationData(row.evidence);

                            return (
                              <tr key={index}>
                                <td
                                  style={{
                                    verticalAlign: "middle",
                                    fontSize: "0.975rem",
                                  }}
                                >
                                  {row.principle}
                                </td>

                                <td
                                  style={{
                                    verticalAlign: "middle",
                                    fontSize: "0.975rem",
                                  }}
                                >
                                  <Chip
                                    label={toCamelCase(row.verdict)}
                                    size="small"
                                    variant="outlined"
                                    icon={
                                      row.verdict !== "No Value Found" && (
                                        <span
                                          style={{
                                            width: 8,
                                            height: 8,
                                            borderRadius: "50%",
                                            backgroundColor:
                                              row.verdict === "COMPLIANT"
                                                ? T.green
                                                : T.amber,
                                          }}
                                        />
                                      )
                                    }
                                    sx={{
                                      ...statusChipBaseSx,
                                      fontSize: "0.9125rem",
                                      fontWeight: 500,

                                      color:
                                        row.verdict === "COMPLIANT"
                                          ? T.green
                                          : row.verdict === "No Value Found"
                                            ? "text.secondary"
                                            : T.amber,

                                      backgroundColor:
                                        row.verdict === "COMPLIANT"
                                          ? T.greenBg
                                          : row.verdict === "No Value Found"
                                            ? "transparent"
                                            : "#fff7ed",

                                      borderColor:
                                        row.verdict === "COMPLIANT"
                                          ? T.green
                                          : row.verdict === "No Value Found"
                                            ? "rgba(0,0,0,0.2)"
                                            : T.amber,

                                      borderStyle:
                                        row.verdict === "No Value Found"
                                          ? "dashed"
                                          : "solid",
                                    }}
                                  />
                                </td>

                                <td
                                  className="scorerObservation"
                                  style={{
                                    wordBreak: "break-word",
                                    paddingLeft: "5%",
                                    fontSize: "0.975rem",
                                  }}
                                >
                                  <div style={{ fontSize: "0.975rem" }}>
                                    <strong>Evidence:</strong> {parsed.evidence}
                                  </div>
                                  <div style={{ fontSize: "0.975rem" }}>
                                    <strong>Rule:</strong> {parsed.invest}
                                  </div>
                                  <div style={{ fontSize: "0.975rem" }}>
                                    <strong>Reasoning:</strong>{" "}
                                    {parsed.reasoning}
                                  </div>
                                  <div style={{ fontSize: "0.975rem" }}>
                                    <strong>Impact:</strong> {parsed.impact}
                                  </div>
                                </td>
                              </tr>
                            );
                          })
                      ) : (
                        <tr>
                          <td colSpan={3} style={{ fontSize: "0.975rem" }}>
                            No Data Found
                          </td>
                        </tr>
                      )}

                      <tr>
                        <th style={{ width: "18%", fontSize: "0.975rem" }}>
                          Overall INVEST Verdict:
                        </th>

                        <th
                          style={{
                            textAlign: "center",
                            width: "22%",
                            fontSize: "0.975rem",
                          }}
                        >
                          <Box
                            sx={{
                              display: "flex",
                              alignItems: "center",
                              gap: 1,
                            }}
                          >
                            <Chip
                              label={toCamelCase(investData.verdict)}
                              size="small"
                              variant="outlined"
                              icon={
                                investData.verdict !== "No Value Found" && (
                                  <span
                                    style={{
                                      width: 8,
                                      height: 8,
                                      borderRadius: "50%",
                                      backgroundColor:
                                        investData.verdict === "COMPLIANT"
                                          ? T.green
                                          : T.amber,
                                    }}
                                  />
                                )
                              }
                              sx={{
                                ...statusChipBaseSx,
                                fontSize: "0.9125rem",
                                fontWeight: 500,

                                color:
                                  investData.verdict === "COMPLIANT"
                                    ? T.green
                                    : investData.verdict === "No Value Found"
                                      ? "text.secondary"
                                      : T.amber,

                                backgroundColor:
                                  investData.verdict === "COMPLIANT"
                                    ? T.greenBg
                                    : investData.verdict === "No Value Found"
                                      ? "transparent"
                                      : "#fff7ed",

                                borderColor:
                                  investData.verdict === "COMPLIANT"
                                    ? T.green
                                    : investData.verdict === "No Value Found"
                                      ? "rgba(0,0,0,0.2)"
                                      : T.amber,

                                borderStyle:
                                  investData.verdict === "No Value Found"
                                    ? "dashed"
                                    : "solid",
                              }}
                            />
                          </Box>
                        </th>

                        <td />
                      </tr>
                    </tbody>
                  </table>
                </Box>
              )}

              {tab === "iso" && (
                <Box>
                  <Box
                    sx={{
                      display: "flex",
                      gap: 1,
                      p: 1,
                      background: T.greenBg,
                      borderRadius: "0.6rem",
                      mb: 2,
                      alignItems: "center",
                    }}
                  >
                    <Label style={{ margin: 0 }}>Overall Verdict</Label>
                    <Pill
                      color={
                        isoData.score === "Optimized" ||
                        isoData.score === "Managed"
                          ? "green"
                          : isoData.score === "Emergent" ||
                              isoData.score === "Defined"
                            ? "amber"
                            : "error"
                      }
                    >
                      {isoData.passed !== "No Value Found" && `✓`}{" "}
                      {isoData.passed}
                    </Pill>
                    <ScorecardDetails
                      rowsName="iso"
                      columns={["Score", "Score Definition"]}
                    />
                  </Box>

                  <table
                    className="table scorerTable"
                    style={{ width: "100%", fontSize: "0.975rem" }}
                  >
                    <thead>
                      <tr>
                        <th style={{ width: "18%", fontSize: "0.975rem" }}>
                          Dimensions
                        </th>
                        <th style={{ width: "22%", fontSize: "0.975rem" }}>
                          Score
                        </th>
                        <th
                          style={{
                            width: "60%",
                            paddingLeft: "5%",
                            fontSize: "0.975rem",
                          }}
                        >
                          Observation
                        </th>
                      </tr>
                    </thead>

                    <tbody>
                      {Array.isArray(isoData?.rows) &&
                      isoData?.rows.length > 0 ? (
                        isoData.rows
                          .sort((a, b) =>
                            a.dimension.localeCompare(b.dimension),
                          )
                          .map((row, index) => {
                            const parsed = extractObservationData(
                              row.obs || "",
                            );

                            return (
                              <tr key={index}>
                                <td
                                  style={{
                                    verticalAlign: "middle",
                                    fontSize: "0.975rem",
                                  }}
                                >
                                  {row.dimension}
                                </td>

                                <td
                                  style={{
                                    verticalAlign: "middle",
                                    fontSize: "0.975rem",
                                  }}
                                >
                                  <Chip
                                    label={row.score}
                                    size="small"
                                    variant="outlined"
                                    icon={
                                      row.score !== "No Value Found" && (
                                        <span
                                          style={{
                                            width: 8,
                                            height: 8,
                                            borderRadius: "50%",
                                            backgroundColor:
                                              row.score === "Optimized" ||
                                              row.score === "Managed"
                                                ? T.green
                                                : row.score === "Emergent" ||
                                                    row.score === "Defined"
                                                  ? T.amber
                                                  : T.red,
                                          }}
                                        />
                                      )
                                    }
                                    sx={{
                                      ...statusChipBaseSx,
                                      fontSize: "0.9125rem",
                                      fontWeight: 500,
                                      color:
                                        row.score === "Optimized" ||
                                        row.score === "Managed"
                                          ? T.green
                                          : row.score === "Emergent" ||
                                              row.score === "Defined"
                                            ? T.amber
                                            : T.red,
                                      backgroundColor:
                                        row.score === "Optimized" ||
                                        row.score === "Managed"
                                          ? T.greenBg
                                          : row.score === "Emergent" ||
                                              row.score === "Defined"
                                            ? T.amberBg
                                            : T.redBg,
                                      borderColor:
                                        row.score === "Optimized" ||
                                        row.score === "Managed"
                                          ? T.green
                                          : row.score === "Emergent" ||
                                              row.score === "Defined"
                                            ? T.amber
                                            : T.red,
                                      borderStyle:
                                        row.level === "No Value Found"
                                          ? "dashed"
                                          : "solid",
                                    }}
                                  />
                                </td>

                                <td
                                  className="scorerObservation"
                                  style={{
                                    wordBreak: "break-word",
                                    paddingLeft: "5%",
                                    fontSize: "0.975rem",
                                  }}
                                >
                                  <div style={{ fontSize: "0.975rem" }}>
                                    <strong>Evidence:</strong> {parsed.evidence}
                                  </div>
                                  <div style={{ fontSize: "0.975rem" }}>
                                    <strong>Rule:</strong> {parsed.invest}
                                  </div>
                                  <div style={{ fontSize: "0.975rem" }}>
                                    <strong>Reasoning:</strong>{" "}
                                    {parsed.reasoning}
                                  </div>
                                  <div style={{ fontSize: "0.975rem" }}>
                                    <strong>Impact:</strong> {parsed.impact}
                                  </div>
                                </td>
                              </tr>
                            );
                          })
                      ) : (
                        <tr>
                          <td colSpan={3} style={{ fontSize: "0.975rem" }}>
                            No Data Found
                          </td>
                        </tr>
                      )}

                      <tr>
                        <th style={{ width: "18%", fontSize: "0.975rem" }}>
                          Overall ISO Level:
                        </th>

                        <th style={{ width: "22%", fontSize: "0.975rem" }}>
                          <Box
                            sx={{
                              gap: 1,
                            }}
                          >
                            <Box />
                            {/* <span>{isoData.score}</span> */}
                            <Chip
                              label={isoData.score}
                              size="small"
                              variant="outlined"
                              icon={
                                isoData.score !== "No Value Found" && (
                                  <span
                                    style={{
                                      width: 8,
                                      height: 8,
                                      borderRadius: "50%",
                                      backgroundColor:
                                        isoData.score === "Optimized" ||
                                        isoData.score === "Managed"
                                          ? T.green
                                          : isoData.score === "Emergent" ||
                                              isoData.score === "Defined"
                                            ? T.amber
                                            : T.red,
                                    }}
                                  />
                                )
                              }
                              sx={{
                                ...statusChipBaseSx,
                                fontSize: "0.9125rem",
                                fontWeight: 500,
                                color:
                                  isoData.score === "Optimized" ||
                                  isoData.score === "Managed"
                                    ? T.green
                                    : isoData.score === "Emergent" ||
                                        isoData.score === "Defined"
                                      ? T.amber
                                      : T.red,
                                backgroundColor:
                                  isoData.score === "Optimized" ||
                                  isoData.score === "Managed"
                                    ? T.greenBg
                                    : isoData.score === "Emergent" ||
                                        isoData.score === "Defined"
                                      ? T.amberBg
                                      : T.redBg,
                                borderColor:
                                  isoData.score === "Optimized" ||
                                  isoData.score === "Managed"
                                    ? T.green
                                    : isoData.score === "Emergent" ||
                                        isoData.score === "Defined"
                                      ? T.amber
                                      : T.red,
                                borderStyle:
                                  isoData.level === "No Value Found"
                                    ? "dashed"
                                    : "solid",
                              }}
                            />
                          </Box>
                        </th>

                        <td />
                      </tr>
                    </tbody>
                  </table>
                </Box>
              )}

              {tab === "istqb" && (
                <Box>
                  <Box
                    sx={{
                      display: "flex",
                      gap: 1,
                      p: 1,
                      background: T.greenBg,
                      borderRadius: "0.6rem",
                      mb: 2,
                      alignItems: "center",
                    }}
                  >
                    <Label style={{ margin: 0 }}>Overall Verdict</Label>
                    <Pill
                      color={
                        istqbData.overallLevel === "Acceptable"
                          ? "green"
                          : istqbData.overallLevel === "Needs Refinement"
                            ? "amber"
                            : "error"
                      }
                    >
                      {istqbData.passed !== "No Value Found" && `✓`}{" "}
                      {istqbData.passed}
                    </Pill>
                    <ScorecardDetails
                      rowsName="istqb"
                      columns={["Score", "Score Definition"]}
                    />
                  </Box>

                  <table
                    className="table"
                    style={{ width: "100%", fontSize: "0.975rem" }}
                  >
                    <thead>
                      <tr>
                        <th style={{ width: "18%", fontSize: "0.975rem" }}>
                          Principle
                        </th>
                        <th style={{ width: "22%", fontSize: "0.975rem" }}>
                          Status
                        </th>
                        <th
                          style={{
                            width: "60%",
                            paddingLeft: "5%",
                            fontSize: "0.975rem",
                          }}
                        >
                          Observation
                        </th>
                      </tr>
                    </thead>

                    <tbody>
                      {Array.isArray(istqbData?.rows) &&
                      istqbData.rows.length > 0 ? (
                        istqbData.rows
                          .sort((a, b) =>
                            a.principle.localeCompare(b.principle),
                          )
                          .map((row, index) => {
                            const parsed = extractObservationData(row.evidence);

                            return (
                              <tr key={index}>
                                <td
                                  style={{
                                    verticalAlign: "middle",
                                    fontSize: "0.975rem",
                                  }}
                                >
                                  {row.principle}
                                </td>

                                <td
                                  style={{
                                    verticalAlign: "middle",
                                    fontSize: "0.975rem",
                                  }}
                                >
                                  <Chip
                                    label={row.level}
                                    size="small"
                                    variant="outlined"
                                    icon={
                                      row.level !== "No Value Found" && (
                                        <span
                                          style={{
                                            width: 8,
                                            height: 8,
                                            borderRadius: "50%",
                                            backgroundColor:
                                              row.level === "Acceptable"
                                                ? T.green
                                                : row.level ===
                                                    "Needs Refinement"
                                                  ? T.amber
                                                  : T.red,
                                          }}
                                        />
                                      )
                                    }
                                    sx={{
                                      ...statusChipBaseSx,
                                      fontSize: "0.9125rem",
                                      fontWeight: 500,
                                      color:
                                        row.level === "Acceptable"
                                          ? T.green
                                          : row.level === "No Value Found"
                                            ? "text.secondary"
                                            : row.level === "Needs Refinement"
                                              ? T.amber
                                              : T.red,
                                      backgroundColor:
                                        row.level === "Acceptable"
                                          ? T.greenBg
                                          : row.level === "No Value Found"
                                            ? "transparent"
                                            : row.level === "Needs Refinement"
                                              ? T.amberBg
                                              : T.redBg,
                                      borderColor:
                                        row.level === "Acceptable"
                                          ? T.green
                                          : row.level === "No Value Found"
                                            ? "rgba(0,0,0,0.2)"
                                            : row.level === "Needs Refinement"
                                              ? T.amber
                                              : T.red,
                                      borderStyle:
                                        row.level === "No Value Found"
                                          ? "dashed"
                                          : "solid",
                                    }}
                                  />
                                </td>

                                <td
                                  className="scorerObservation"
                                  style={{
                                    wordBreak: "break-word",
                                    paddingLeft: "5%",
                                    fontSize: "0.975rem",
                                  }}
                                >
                                  <div style={{ fontSize: "0.975rem" }}>
                                    <strong>Evidence:</strong> {parsed.evidence}
                                  </div>
                                  <div style={{ fontSize: "0.975rem" }}>
                                    <strong>Rule:</strong> {parsed.invest}
                                  </div>
                                  <div style={{ fontSize: "0.975rem" }}>
                                    <strong>Reasoning:</strong>{" "}
                                    {parsed.reasoning}
                                  </div>
                                  <div style={{ fontSize: "0.975rem" }}>
                                    <strong>Impact:</strong> {parsed.impact}
                                  </div>
                                </td>
                              </tr>
                            );
                          })
                      ) : (
                        <tr>
                          <td colSpan={3} style={{ fontSize: "0.975rem" }}>
                            No Data Found
                          </td>
                        </tr>
                      )}

                      <tr>
                        <th style={{ width: "18%", fontSize: "0.975rem" }}>
                          Overall ISTQB:
                        </th>

                        <th
                          style={{
                            textAlign: "center",
                            width: "22%",
                            fontSize: "0.975rem",
                          }}
                        >
                          <Box
                            sx={{
                              display: "flex",
                              alignItems: "center",
                              gap: 1,
                            }}
                          >
                            <Chip
                              label={istqbData.overallLevel}
                              size="small"
                              variant="outlined"
                              icon={
                                istqbData.overallLevel !== "No Value Found" && (
                                  <span
                                    style={{
                                      width: 8,
                                      height: 8,
                                      borderRadius: "50%",
                                      backgroundColor:
                                        istqbData.overallLevel === "Acceptable"
                                          ? T.green
                                          : istqbData.overallLevel ==
                                              "Needs Refinement"
                                            ? T.amber
                                            : T.red,
                                    }}
                                  />
                                )
                              }
                              sx={{
                                ...statusChipBaseSx,
                                fontSize: "0.9125rem",
                                fontWeight: 500,

                                color:
                                  istqbData.overallLevel === "Acceptable"
                                    ? T.green
                                    : istqbData.overallLevel ===
                                        "No Value Found"
                                      ? "text.secondary"
                                      : istqbData.overallLevel ==
                                          "Needs Refinement"
                                        ? T.amber
                                        : T.red,

                                backgroundColor:
                                  istqbData.overallLevel === "Acceptable"
                                    ? T.greenBg
                                    : istqbData.overallLevel ===
                                        "No Value Found"
                                      ? "transparent"
                                      : istqbData.overallLevel ==
                                          "Needs Refinement"
                                        ? T.amberBg
                                        : T.redBg,

                                borderColor:
                                  istqbData.overallLevel === "Acceptable"
                                    ? T.green
                                    : istqbData.overallLevel ===
                                        "No Value Found"
                                      ? "rgba(0,0,0,0.2)"
                                      : istqbData.overallLevel ==
                                          "Needs Refinement"
                                        ? T.amber
                                        : T.red,

                                borderStyle:
                                  istqbData.overallLevel === "No Value Found"
                                    ? "dashed"
                                    : "solid",
                              }}
                            />
                          </Box>
                        </th>

                        <td />
                      </tr>
                    </tbody>
                  </table>
                </Box>
              )}
            </Card>
          </AccordionDetails>
        </Accordion>
      )}

      {/* ── 9. Sticky footer button ── */}
      <Box
        sx={{
          position: "sticky",
          bottom: -1,
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-end",
          gap: 0.75,
          mt: 2,
          pt: 1,
          pb: 1,
          background: T.bg,
          zIndex: 10,
          borderTop: `0.0625rem solid ${T.border}`,
        }}
      >
        <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 1 }}>
          <Button
            disabled={!isEnrichmentSkipUpliftAllowed}
            variant="outlined"
            onClick={handleSkipUplift}
            sx={{
              pr: 2,
              textTransform: "none",
              borderColor: T.border2,
              color: T.muted,
              "&:hover": {
                borderColor: T.accent,
                color: T.accent,
                backgroundColor: T.accentBg,
              },
            }}
          >
            Skip Uplift
          </Button>
          <Button
            variant="text"
            onClick={handleClick}
            disabled={isRefining}
            startIcon={
              isRefining ? (
                <HourglassTopIcon sx={{ fontSize: "1.225rem" }} />
              ) : (
                <PlayArrowOutlinedIcon sx={{ fontSize: "1.225rem" }} />
              )
            }
            sx={{
              pr: 2,
              backgroundColor: isRefining ? "#d1d5db" : "success.main",
              color: isRefining ? "#6b7280" : "white",
              "&:hover": {
                backgroundColor: isRefining ? "#d1d5db" : "#3ea363",
              },
            }}
          >
            {isRefining
              ? "Continuing To Test Ideas..."
              : "Continue To Test Ideas"}
          </Button>
        </Box>

        {isEnrichmentSkipUpliftAllowed && (
                    <Typography
                      sx={{
                        fontSize: "0.7rem",
                        fontWeight: 400,
                        color: T.red,  
                      }}
                    >
                      *Skipping Uplift will ignore Enriched AC's and NFRS
                    </Typography>
        )}
      </Box>

      <AnswerInsightsModal
        apiCallSwitch={
          Array.isArray(insightModal?.data) && insightModal.data.length > 0
        }
        open={insightModal.open}
        data={insightModal.data}
        onClose={() => setInsightModal({ open: false })}
      />
      <Dialog
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        maxWidth="md"
        fullWidth
        PaperProps={{
          sx: {
            borderRadius: "1rem",
            boxShadow: "0 1.35rem 3.85rem rgba(0,0,0,0.25)",
          },
        }}
      >
        <EvaluationReport
          data={reportData}
          onClose={() => setReportOpen(false)}
        />
      </Dialog>
    </Box>
  );
};

export default EnrichmentResponse;
