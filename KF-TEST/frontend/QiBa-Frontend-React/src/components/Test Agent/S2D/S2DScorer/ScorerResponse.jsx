import React, { useState, useMemo } from "react";
import {
  Box,
  Tooltip,
  Typography,
  Button,
  Dialog,
  Card as MuiCard,
} from "@mui/material";
import SummarizeOutlinedIcon from "@mui/icons-material/SummarizeOutlined";
import LightbulbOutlinedIcon from "@mui/icons-material/LightbulbOutlined";
import AnalyticsOutlinedIcon from "@mui/icons-material/AnalyticsOutlined";
import { Tabs, Tab } from "@mui/material";
import { extractObservationData } from "../../Agent Response/formatAgentResponse";
import StoryCard from "./StoryCard";
import PlayArrowOutlinedIcon from "@mui/icons-material/PlayArrowOutlined";
import HourglassTopIcon from "@mui/icons-material/HourglassTop";

import { Chip, Avatar } from "@mui/material";
import RagEvalScoreRow from "../../../Chat AI/RagEvalScoreRow";
import AnswerInsightsModal from "../../../Chat AI V2/AnswerInsightsModal";
import { getKBFabricInsights,saveSkipUplift } from "../s2dService";
import CircularProgress from "@mui/material/CircularProgress";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import EvaluationReport from "../Evaluation Report/EvaluationReport";
import ConfidenceTrigger from "../Evaluation Report/ConfidenceTrigger";
import ScorecardDetails from "./ScorecardDetails";
const EVAL_FLAG = import.meta.env.VITE_SHOW_EVAL_S2D?.trim() === "true";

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
const Card = ({ children, highlight, style }) => (
  <MuiCard
    sx={{
      p: 2,
      fontSize: "0.975rem",
      borderRadius: "0.725rem",
      background: T.surface,
      border: `1px solid ${highlight || T.border} `,
      boxShadow: "0 1px 2px rgba(0,0,0,0.05)",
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
      letterSpacing: ".5px",
      ...style,
    }}
  >
    {children}
  </Typography>
);

const Pill = ({ children, color }) => {
  const map = {
    green: { color: T.green, bg: T.greenBg },
    amber: { color: T.amber, bg: "#fff7ed" },
    blue: { color: T.blue, bg: "#eff6ff" },
    error: { color: T.red, bg: T.redBg },
  };

  const c = map[color];

  return (
    <Box
      sx={{
        fontSize: "0.7875rem",
        px: 1.2,
        py: 0.3,
        borderRadius: "0.475rem",
        background: c.bg,
        border: `1px solid ${c.color} `,
        color: c.color,
        fontWeight: 600,
      }}
    >
      {children}
    </Box>
  );
};

const ScoreBar = ({ score }) => (
  <Box sx={{ fontSize: "0.9125rem", fontWeight: 600, color: T.text }}>
    {score} / 5
  </Box>
);

// Status / Score chips grow with label text instead of clipping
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
    marginLeft: "4px",
    flexShrink: 0,
    alignSelf: "center",
  },
};

// const StageSummary = ({
//   title = "",
//   points = [],
//   evalData,
//   apiResponse,
//   setInsightModal,
//   isInsightLoading,
//   setIsInsightLoading,
//   setReportOpen,
//   reportOpen,
//   setReportData,
//   reportData,
// }) => (
//   <Card style={{ borderLeft: `1px solid ${T.amber} `, pt: "2" }}>
//     <Box
//       sx={{
//         display: "flex",
//         justifyContent: "space-between",
//         alignItems: "center",
//       }}
//     >
//       <Box sx={{ display: "flex", gap: 1 }}>
//         <SummarizeOutlinedIcon sx={{ color: T.amber }} />
//         <Typography sx={{ fontWeight: 700, mb: 1 }}>{title}</Typography>
//       </Box>
//       <Box sx={{ display: "flex", alignItems: "center" }}>
//         {title === "Summary and Insights" && EVAL_FLAG && (
//           <Tooltip
//             arrow
//             placement="right"
//             componentsProps={{
//               tooltip: {
//                 sx: {
//                   backgroundColor: "transparent",
//                   p: 0,
//                 },
//               },
//             }}
//             title="Evaluation Report"
//           >
//             {/* <Typography
//               onClick={() => setReportOpen(true)}
//               sx={{
//                 margin: "1px",
//                 ml: -1,
//                 width: 60,
//                 height: 18,
//                 borderRadius: "10%",
//                 border: `1.5px solid ${T.amber}`,
//                 color: T.amber,
//                 display: "flex",
//                 alignItems: "center",
//                 justifyContent: "center",
//                 cursor: "pointer",
//                 fontSize: 10,
//               }}
//             >
//               Confidence
//             </Typography> */}

//             <ConfidenceTrigger
//               eval_id={apiResponse?.eval_id}
//               setReportData={setReportData}
//               setReportOpen={setReportOpen}
//             />
//           </Tooltip>
//         )}

//         {isInsightLoading ? (
//           <CircularProgress
//             size={18}
//             thickness={5}
//             sx={{
//               ml: 1,
//               "& .MuiCircularProgress-circle": {
//                 stroke: T.amber,
//               },
//             }}
//           />
//         ) : (
//           <InfoOutlinedIcon
//             sx={{ color: T.amber }}
//             className="cursor-pointer ms-2"
//             onClick={async () => {
//               try {
//                 setIsInsightLoading(true);

//                 const insightData = await getKBFabricInsights(
//                   apiResponse?.insight_id,
//                 );

//                 if (insightData?.insight_json) {
//                   setInsightModal({
//                     open: true,
//                     data: {
//                       reranked_paths: insightData.insight_json.reranked_paths,
//                       reranked_chunks: insightData.insight_json.reranked_chunks,
//                     },
//                   });
//                 }
//               } catch (error) {
//                 console.error("Failed to fetch KB Fabric insights:", error);
//               } finally {
//                 setIsInsightLoading(false);
//               }
//             }}
//           />
//         )}
//       </Box>
//     </Box>

//     {Array.isArray(points) && points.length > 0 ? (
//       points.map((p, i) => (
//         <Typography key={i} sx={{ fontSize: 13, mb: 0.5 }}>
//           <span style={{ color: T.amber, marginRight: 6 }}>•</span> {p}
//         </Typography>
//       ))
//     ) : (
//       <Typography sx={{ fontSize: 13, mb: 0.5, pl: 3 }}>No Data</Typography>
//     )}
//   </Card>
// );

const StageSummary = ({
  title = "",
  points = [],
  evalData,
  apiResponse,
  setInsightModal,
  isInsightLoading,
  setIsInsightLoading,
  setReportOpen,
  reportOpen,
  setReportData,
  reportData,
}) => {
  const [expanded, setExpanded] = useState(false);

  const DEFAULT_VISIBLE_COUNT = 2;
  const hasMore =
    Array.isArray(points) && points.length > DEFAULT_VISIBLE_COUNT;
  const visiblePoints =
    Array.isArray(points) && !expanded
      ? points.slice(0, DEFAULT_VISIBLE_COUNT)
      : points;

  return (
    <Card style={{ borderLeft: `1px solid ${T.green} `, pt: "2" }}>
      <Box
        sx={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <Box sx={{ display: "flex", gap: 1 }}>
          <SummarizeOutlinedIcon sx={{ color: T.green, fontSize: "1.6rem" }} />
          <Typography sx={{ fontSize: "1rem", fontWeight: 700, mb: 1 }}>
            {title}
          </Typography>
        </Box>
        <Box sx={{ display: "flex", alignItems: "center" }}>
          {title === "Summary and Insights" && EVAL_FLAG && (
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
              {/* <Typography
                onClick={() => setReportOpen(true)}
                sx={{
                  margin: "1px",
                  ml: -1,
                  width: 60,
                  height: 18,
                  borderRadius: "10%",
                  border: `1.5px solid ${T.amber}`,
                  color: T.amber,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: "pointer",
                  fontSize: 10,
                }}
              >
                Confidence
              </Typography> */}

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
              sx={{ color: T.green, fontSize: "1.6rem" }}
              className="cursor-pointer"
              onClick={() => {
                try {
                  setIsInsightLoading(true);

                  // const insightData = await getKBFabricInsights(
                  //   Array.isArray(apiResponse?.insight_ids) &&
                  //     apiResponse.insight_ids.length > 0
                  //     ? apiResponse.insight_ids[
                  //         apiResponse.insight_ids.length - 1
                  //       ]
                  //     : null,
                  // );

                  setInsightModal({
                    open: true,
                    data:
                      Array.isArray(apiResponse?.insight_ids) &&
                      apiResponse.insight_ids.length > 0
                        ? apiResponse.insight_ids
                        : [],
                  });
                } catch (error) {
                  console.error("Failed to fetch KB Fabric insights:", error);
                } finally {
                  setIsInsightLoading(false);
                }
              }}
            />
          )}
        </Box>
      </Box>

      {Array.isArray(points) && points.length > 0 ? (
        <>
          {visiblePoints.map((p, i) => (
            <Typography key={i} sx={{ fontSize: "0.9125rem", mb: 0.5 }}>
              <span
                style={{
                  fontSize: "0.9125rem",
                  color: T.green,
                  marginRight: 6,
                }}
              >
                •
              </span>{" "}
              {p}
            </Typography>
          ))}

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
        </>
      ) : (
        <Typography sx={{ fontSize: "0.9125rem", mb: 0.5, pl: 3 }}>
          No Data
        </Typography>
      )}
    </Card>
  );
};
const formatKey = (key) => key.charAt(0).toUpperCase() + key.slice(1);

const toCamelCase = (value) => {
  if (!value || typeof value !== "string") return value;
  if (value === "No Value Found" || value === "-") return value;
  return value.charAt(0).toUpperCase() + value.slice(1).toLowerCase();
};

const mapApiToUi = (api = {}) => {
  return {
    investData: {
      verdict: api?.investScorecard?.verdict || "No Value Found",
      passed: `${
        api?.investScorecard && Object.keys(api.investScorecard).length > 0
          ? `${
              Object.values(api.investScorecard).filter(
                (item) => item?.verdict === "COMPLIANT",
              ).length
            } / 6  principles passed`
          : "No Value Found"
      }`,
      rows: Object.entries(api?.investScorecard || {})
        .filter(([k]) => k !== "verdict")
        .map(([key, val]) => ({
          principle: formatKey(key),
          evidence: val?.observation || "-",
          verdict: val?.verdict || "-",
        })),
    },

    isoData: {
      score: api?.isoScorecard?.overallLevel || "No ISO Score Found",
      rows: Object.entries(api?.isoScorecard || {})
        .filter(([k]) => k !== "overallLevel")
        .map(([key, val]) => ({
          dimension: formatKey(key),
          score: val?.level || 0,
          obs: `Level ${val?.observation || 0} `,
        })),
      passed: `${
        api?.isoScorecard && Object.keys(api.isoScorecard).length > 0
          ? `${
              Object.entries(api.isoScorecard).filter(
                ([key, val]) =>
                  key !== "overallLevel" &&
                  (val?.level === "Managed" || val?.level === "Optimized"),
              ).length
            } / 7 principles passed`
          : "No Value Found"
      }`,
    },

    istqbData: {
      overallLevel: api?.istqbScorecard?.overallLevel || "No Value Found",
      passed: `${
        api?.istqbScorecard && Object.keys(api.istqbScorecard).length > 0
          ? `${
              Object.entries(api.istqbScorecard).filter(
                ([key, val]) =>
                  key !== "overallLevel" && val?.level === "Acceptable",
              ).length
            } / 6 principles passed`
          : "No Value Found"
      }`,
      rows: Object.entries(api?.istqbScorecard || {})
        .filter(([key]) => key !== "overallLevel")
        .map(([key, val]) => ({
          principle: formatKey(key),
          evidence: val?.observation || "-",
          level: val?.level || "-",
        })),
    },

    recommendations: {
      invest: api?.investRecommendations || [],
      iso: api?.isoRecommendations || [],
      istqb: api?.istqbRecommendations || [],
    },

    summaryPoints: api?.summary || [],
    userInterventionRequired: api?.userInterventionRequired || [],
    attentionAreas: api?.attentionAreas || [],
  };
};

const ScorerResponse = ({ apiResponse, updateStatus,isScorerSkipUpliftAllowed,isEnrichmentSkipped,s2dStorySrNo }) => {
  const [tab, setTab] = useState("");
  const [isRefining, setIsRefining] = useState(false);
  const [insightModal, setInsightModal] = useState({
    open: false,
    data: null,
  });
  const [isInsightLoading, setIsInsightLoading] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportData, setReportData] = useState();

  const mappedData = useMemo(() => {
    if (!apiResponse?.data) return null;
    if (
      apiResponse?.data?.investScorecard &&
      Object.keys(apiResponse?.data?.investScorecard || {}).length > 0
    ) {
      setTab("invest");
    } else if (
      apiResponse?.data?.isoScorecard &&
      Object.keys(apiResponse?.data?.isoScorecard || {}).length > 0
    ) {
      setTab("iso");
    } else if (
      apiResponse?.data?.istqbScorecard &&
      Object.keys(apiResponse?.data?.istqbScorecard || {}).length > 0
    ) {
      setTab("istqb");
    }
    return mapApiToUi(apiResponse.data);
  }, [apiResponse]);

  if (!mappedData) {
    return (
      <Box
        sx={{
          height: "40vh",
          p: 2,
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
        }}
      >
        <Typography
          sx={{
            fontSize: "0.975rem",
            fontWeight: 600,
            color: T.muted,
            textAlign: "center",
          }}
        >
          Loading assessment...
        </Typography>
      </Box>
    );
  }

  const {
    investData,
    isoData,
    istqbData,
    recommendations,
    summaryPoints,
    userInterventionRequired,
    attentionAreas,
  } = mappedData;

  const handleClick = () => {
    updateStatus(1, "pending");
  };

const handleSkipUplift = async () => {
  try {
    const response = await saveSkipUplift({
      s2dStorySrNo: s2dStorySrNo,
      skipUplift: true,
      currentStepOrder: 0,
    });

    if (response) {
      updateStatus(1, "skipped",true);
    }
  } catch (err) {
    console.error("Skip uplift failed:", err);
  }
};
  return (
    <Box
      sx={{
        background: T.bg,
        p: 2,
        pb: 0,
        fontSize: "0.975rem",

        fontFamily: "'DM Sans', system-ui, sans-serif !important",
        "& *": {
          fontFamily: "'DM Sans', system-ui, sans-serif !important",
        },
      }}
    >
      <Box
        sx={{
          mb: 2,
        }}
      >
        <StageSummary
          title="Summary and Insights"
          points={summaryPoints || []}
          evalData={apiResponse?.data?.evalData || {}}
          apiResponse={apiResponse}
          setInsightModal={setInsightModal}
          isInsightLoading={isInsightLoading}
          setIsInsightLoading={setIsInsightLoading}
          setReportOpen={setReportOpen}
          reportOpen={reportOpen}
          setReportData={setReportData}
          reportData={reportData}
        />
      </Box>

      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(50px, 1fr))",
          gap: 2,
          mb: 2,
        }}
      >
        {apiResponse?.data?.investScorecard &&
          Object.keys(apiResponse?.data?.investScorecard || {}).length > 0 && (
            <Card
              highlight={
                investData?.verdict === "COMPLIANT"
                  ? T.green
                  : investData?.verdict === "GAPS"
                    ? T.amber
                    : "inherit"
              }
            >
              <Label>INVEST Verdict</Label>
              <Typography
                sx={{
                  fontSize: "0.975rem",
                  fontWeight: 800,
                  mt: 1,
                  color:
                    investData?.verdict === "COMPLIANT"
                      ? T.green
                      : investData?.verdict === "GAPS"
                        ? T.amber
                        : "inherit",
                }}
              >
                {investData?.verdict !== "No Value Found" &&
                  toCamelCase(investData?.verdict)}
              </Typography>
              <Typography sx={{ fontSize: "0.85rem" }}>
                {investData?.passed}
              </Typography>
            </Card>
          )}

        {apiResponse?.data?.isoScorecard &&
          Object.keys(apiResponse?.data?.isoScorecard || {}).length > 0 && (
            <Card
              highlight={
                isoData.score === "Optimized" || isoData.score === "Managed"
                  ? T.green
                  : isoData.score === "Emergent" || isoData.score === "Defined"
                    ? T.amber
                    : T.red
              }
            >
              <Label>ISO Maturity</Label>
              {isoData.score !== "No ISO Score Found" ? (
                <>
                  <Typography
                    sx={{
                      fontSize: "0.975rem",
                      fontWeight: 800,
                      mt: 1,
                      color:
                        isoData.score === "Optimized" ||
                        isoData.score === "Managed"
                          ? T.green
                          : isoData.score === "Emergent" ||
                              isoData.score === "Defined"
                            ? T.amber
                            : T.red,
                    }}
                  >
                    {isoData.score}
                  </Typography>
                  {/* <div style={{ color: "#444" }}>Overall 7 Dimensions</div> */}
                  <Typography sx={{ fontSize: "0.85rem" }}>
                    {isoData?.passed}
                  </Typography>
                </>
              ) : (
                <Typography sx={{ fontSize: "0.85rem", mt: 1 }}>
                  {isoData.score}
                </Typography>
              )}
            </Card>
          )}

        {apiResponse?.data?.istqbScorecard &&
          Object.keys(apiResponse?.data?.istqbScorecard || {}).length > 0 && (
            <Card
              highlight={
                istqbData?.overallLevel === "Acceptable"
                  ? T.green
                  : istqbData?.overallLevel === "Needs Refinement"
                    ? T.amber
                    : T.red
              }
            >
              <Label>ISTQB Level</Label>
              <Typography
                sx={{
                  fontSize: "0.975rem",
                  fontWeight: 800,
                  mt: 1,
                  color:
                    istqbData?.overallLevel === "Acceptable"
                      ? T.green
                      : istqbData?.overallLevel === "Needs Refinement"
                        ? T.amber
                        : T.red,
                }}
              >
                {istqbData?.overallLevel !== "No Value Found" &&
                  istqbData?.overallLevel}
              </Typography>
              <Typography sx={{ fontSize: "0.85rem" }}>
                {istqbData?.passed}
              </Typography>
            </Card>
          )}
      </Box>

      {((apiResponse?.data?.investScorecard &&
        Object.keys(apiResponse?.data?.investScorecard || {}).length > 0) ||
        (apiResponse?.data?.isoScorecard &&
          Object.keys(apiResponse?.data?.isoScorecard || {}).length > 0) ||
        (apiResponse?.data?.istqbScorecard &&
          Object.keys(apiResponse?.data?.istqbScorecard || {}).length > 0)) && (
        <Card>
          <Box
            sx={{
              borderBottom: `1px solid ${T.border}`,
              mb: 2,
            }}
          >
            <Tabs
              value={tab}
              onChange={(e, val) => setTab(val)}
              variant="fullWidth"
              sx={{
                width: "60%",
                minHeight: "unset",
                p: 0,

                "& .MuiTabs-flexContainer": {
                  width: "100%",
                  gap: 0.5,
                },

                "& .MuiTabs-indicator": {
                  display: "none",
                },

                "& .MuiTab-root": {
                  flex: 1,
                  minWidth: 0,
                  maxWidth: "none",
                  minHeight: "2.35rem",
                  fontSize: "0.975rem",
                  color: "#666",
                  position: "relative",
                  borderRadius: "0.6rem 0.6rem 0 0", // 8px
                  transition: "all 0.2s ease",
                  zIndex: 1,
                  px: 1.5,
                  margin: 0.5,
                },

                "& .Mui-selected": {
                  backgroundColor: "#f3f4f6",
                  color: "#000 !important",
                  fontWeight: 700,
                  borderRadius: "0.475rem 0.475rem 0 0", // 6px
                },

                "& .MuiTab-root:not(:last-of-type)::after": {
                  content: '"|"',
                  position: "absolute",
                  right: 0,
                  top: "50%",
                  transform: "translateY(-50%)",
                  color: "#cbd5e1",
                  fontSize: "0.975rem",
                  fontWeight: 400,
                  zIndex: 3,
                },
              }}
            >
              {apiResponse?.data?.investScorecard &&
                Object.keys(apiResponse?.data?.investScorecard || {}).length >
                  0 && (
                  <Tab
                    value="invest"
                    label={
                      <Box
                        sx={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          gap: 1,
                          width: "100%",
                          minWidth: 0,
                        }}
                      >
                        <LightbulbOutlinedIcon
                          sx={{
                            color: T.blue,
                            fontSize: "1.225rem",
                            flexShrink: 0,
                          }}
                        />
                        <span
                          style={{
                            fontSize: "0.7875rem",
                            fontWeight: 700,
                            whiteSpace: "normal",
                            textAlign: "center",
                            lineHeight: 1.25,
                          }}
                        >
                          INVEST Scorecard
                        </span>
                      </Box>
                    }
                  />
                )}
              {apiResponse?.data?.isoScorecard &&
                Object.keys(apiResponse?.data?.isoScorecard || {}).length >
                  0 && (
                  <Tab
                    value="iso"
                    label={
                      <Box
                        sx={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          gap: 1,
                          width: "100%",
                          minWidth: 0,
                        }}
                      >
                        <AnalyticsOutlinedIcon
                          sx={{
                            color: T.blue,
                            fontSize: "1.225rem",
                            flexShrink: 0,
                          }}
                        />
                        <span
                          style={{
                            fontSize: "0.7875rem",
                            fontWeight: 700,
                            whiteSpace: "normal",
                            textAlign: "center",
                            lineHeight: 1.25,
                          }}
                        >
                          ISO Scorecard
                        </span>
                      </Box>
                    }
                  />
                )}

              {apiResponse?.data?.istqbScorecard &&
                Object.keys(apiResponse?.data?.istqbScorecard || {}).length >
                  0 && (
                  <Tab
                    value="istqb"
                    label={
                      <Box
                        sx={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          gap: 1,
                          width: "100%",
                          minWidth: 0,
                        }}
                      >
                        <AnalyticsOutlinedIcon
                          sx={{
                            color: T.blue,
                            fontSize: "1.225rem",
                            flexShrink: 0,
                          }}
                        />
                        <span
                          style={{
                            fontSize: "0.7875rem",
                            fontWeight: 700,
                            whiteSpace: "normal",
                            textAlign: "center",
                            lineHeight: 1.25,
                          }}
                        >
                          ISTQB Scorecard
                        </span>
                      </Box>
                    }
                  />
                )}
            </Tabs>
          </Box>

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
                  color={investData.verdict === "COMPLIANT" ? "green" : "amber"}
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
                              item.toLowerCase() === a.principle?.toLowerCase(),
                          ) -
                          investOrder.findIndex(
                            (item) =>
                              item.toLowerCase() === b.principle?.toLowerCase(),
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
                                <strong>Reasoning:</strong> {parsed.reasoning}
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
                    isoData.score === "Optimized" || isoData.score === "Managed"
                      ? "green"
                      : isoData.score === "Emergent" ||
                          isoData.score === "Defined"
                        ? "amber"
                        : "error"
                  }
                >
                  {isoData.passed !== "No Value Found" && `✓`} {isoData.passed}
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
                  {Array.isArray(isoData?.rows) && isoData?.rows.length > 0 ? (
                    isoData.rows
                      .sort((a, b) => a.dimension.localeCompare(b.dimension))
                      .map((row, index) => {
                        const parsed = extractObservationData(row.obs || "");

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
                                <strong>Reasoning:</strong> {parsed.reasoning}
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
                      .sort((a, b) => a.principle.localeCompare(b.principle))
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
                                            : row.level === "Needs Refinement"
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
                                <strong>Reasoning:</strong> {parsed.reasoning}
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
                                : istqbData.overallLevel === "No Value Found"
                                  ? "text.secondary"
                                  : istqbData.overallLevel == "Needs Refinement"
                                    ? T.amber
                                    : T.red,

                            backgroundColor:
                              istqbData.overallLevel === "Acceptable"
                                ? T.greenBg
                                : istqbData.overallLevel === "No Value Found"
                                  ? "transparent"
                                  : istqbData.overallLevel == "Needs Refinement"
                                    ? T.amberBg
                                    : T.redBg,

                            borderColor:
                              istqbData.overallLevel === "Acceptable"
                                ? T.green
                                : istqbData.overallLevel === "No Value Found"
                                  ? "rgba(0,0,0,0.2)"
                                  : istqbData.overallLevel == "Needs Refinement"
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
      )}

      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(50px, 1fr))",
          gap: 2,
          mt: 2,
        }}
      >
        {Array.isArray(recommendations.invest) &&
          recommendations.invest.length > 0 && (
            <Card highlight={T.blue}>
              <Box sx={{ display: "flex", gap: 1 }}>
                <LightbulbOutlinedIcon
                  sx={{ color: T.blue, fontSize: "1.6rem" }}
                />
                <Typography sx={{ fontSize: "1rem", fontWeight: 700, mb: 1 }}>
                  INVEST Recommendations
                </Typography>
              </Box>

              {Array.isArray(recommendations.invest) &&
              recommendations.invest.length > 0 ? (
                recommendations.invest.map((value, i) => (
                  <Typography key={i} sx={{ fontSize: "0.9125rem" }}>
                    <span
                      style={{
                        fontSize: "0.9125rem",
                        color: T.blue,
                        marginRight: 6,
                      }}
                    >
                      •
                    </span>{" "}
                    {value}
                  </Typography>
                ))
              ) : (
                <Typography sx={{ fontSize: "0.9125rem", mb: 0.5, pl: 3 }}>
                  No Data
                </Typography>
              )}
            </Card>
          )}

        {Array.isArray(recommendations.iso) &&
          recommendations.iso.length > 0 && (
            <Card highlight={T.blue}>
              <Box sx={{ display: "flex", gap: 1 }}>
                <AnalyticsOutlinedIcon
                  sx={{ color: T.blue, fontSize: "1.6rem" }}
                />
                <Typography sx={{ fontSize: "1rem", fontWeight: 700, mb: 1 }}>
                  ISO Recommendations
                </Typography>
              </Box>

              {Array.isArray(recommendations.iso) &&
              recommendations.iso.length > 0 ? (
                recommendations.iso.map((value, i) => (
                  <Typography key={i} sx={{ fontSize: "0.9125rem" }}>
                    <span
                      style={{
                        fontSize: "0.9125rem",
                        color: T.blue,
                        marginRight: 6,
                      }}
                    >
                      •
                    </span>{" "}
                    {value}
                  </Typography>
                ))
              ) : (
                <Typography sx={{ fontSize: "0.9125rem", mb: 0.5, pl: 3 }}>
                  No Data
                </Typography>
              )}
            </Card>
          )}
      </Box>

      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(50px, 1fr))",
          gap: 2,
          mt: 2,
        }}
      >
        {Array.isArray(recommendations.istqb) &&
          recommendations.istqb.length > 0 && (
            <Card highlight={T.blue}>
              <Box sx={{ display: "flex", gap: 1 }}>
                <AnalyticsOutlinedIcon
                  sx={{ color: T.blue, fontSize: "1.6rem" }}
                />
                <Typography sx={{ fontSize: "1rem", fontWeight: 700, mb: 1 }}>
                  ISTQB Recommendations
                </Typography>
              </Box>

              {Array.isArray(recommendations.istqb) &&
              recommendations.istqb.length > 0 ? (
                recommendations.istqb.map((value, i) => (
                  <Typography key={i} sx={{ fontSize: "0.9125rem" }}>
                    <span
                      style={{
                        fontSize: "0.9125rem",
                        color: T.blue,
                        marginRight: 6,
                      }}
                    >
                      •
                    </span>{" "}
                    {value}
                  </Typography>
                ))
              ) : (
                <Typography sx={{ fontSize: "0.9125rem", mb: 0.5, pl: 3 }}>
                  No Data
                </Typography>
              )}
            </Card>
          )}

        {Array.isArray(attentionAreas) && attentionAreas.length > 0 && (
          <Card highlight={T.amber}>
            <Typography sx={{ fontSize: "1rem", fontWeight: 700, mb: 1 }}>
              Attention Areas
            </Typography>
            {Array.isArray(attentionAreas) && attentionAreas.length > 0 ? (
              attentionAreas.map((value, i) => (
                <Typography key={i} sx={{ fontSize: "0.9125rem" }}>
                  <span
                    style={{
                      fontSize: "0.9125rem",
                      color: T.amber,
                      marginRight: 6,
                    }}
                  >
                    •
                  </span>{" "}
                  {value}
                </Typography>
              ))
            ) : (
              <Typography sx={{ fontSize: "0.9125rem", mb: 0.5, pl: 3 }}>
                No Data
              </Typography>
            )}
            {/* <Typography sx={{ fontWeight: 800, mt: 1, color: T.amber }}>
                        Low Score Areas 
                    </Typography> */}
          </Card>
        )}
      </Box>

      {Array.isArray(userInterventionRequired) &&
        userInterventionRequired.length > 0 && (
          <Card style={{ marginTop: "2vh" }}>
            <Box>
              <Typography sx={{ fontSize: "1rem", fontWeight: 700, mb: 1 }}>
                User Intervention Required
              </Typography>
            </Box>

            <Box>
              <table
                className="table scorerTable"
                style={{ width: "100%", fontSize: "0.975rem" }}
              >
                <thead>
                  <tr>
                    <th style={{ width: "20%", fontSize: "0.975rem" }}>
                      Principle
                    </th>
                    <th
                      style={{
                        width: "80%",
                        paddingLeft: "5%",
                        fontSize: "0.975rem",
                      }}
                    >
                      Action Required
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {userInterventionRequired.map((item, index) => {
                    const formattedType = item?.type?.toUpperCase() || "-";
                    const formattedArea = item?.area
                      ? item.area.charAt(0).toUpperCase() + item.area.slice(1)
                      : "-";

                    return (
                      <tr key={index}>
                        <td
                          style={{
                            verticalAlign: "middle",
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
                            <span style={{ fontSize: "0.975rem" }}>
                              {formattedType}.{formattedArea}
                            </span>
                          </Box>
                        </td>

                        <td
                          style={{
                            wordBreak: "break-word",
                            paddingLeft: "5%",
                            fontSize: "0.975rem",
                          }}
                        >
                          {item?.reason || "-"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </Box>
          </Card>
        )}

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
          borderTop: `1px solid ${T.border}`,
        }}
      >
        <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 1 }}>
          <Button
            disabled={!isScorerSkipUpliftAllowed}
            variant="outlined"
            onClick={handleSkipUplift}
            sx={{
              pr: 2,
              fontSize: "0.975rem",
              borderRadius: "0.6rem",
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
            disabled={isRefining || isEnrichmentSkipped}
            startIcon={
              isRefining ? (
                <HourglassTopIcon sx={{ fontSize: "1.225rem" }} />
              ) : (
                <PlayArrowOutlinedIcon sx={{ fontSize: "1.225rem" }} />
              )
            }
            sx={{
              pr: 2,
              fontSize: "0.975rem",
              borderRadius: "0.6rem", // 8px
              backgroundColor:
                isRefining || isEnrichmentSkipped ? "#d1d5db" : "success.main",
              color: isRefining || isEnrichmentSkipped ? "#6b7280" : "white",
              "&:hover": {
                backgroundColor:
                  isRefining || isEnrichmentSkipped ? "#d1d5db" : "#3ea363",
              },
            }}
          >
            {isRefining
              ? "Continuing to Enrichment..."
              : "Continue to Enrichment"}
          </Button>
        </Box>

        {isScorerSkipUpliftAllowed && (
          <Typography
                      sx={{
                        fontSize: "0.7rem",
                        fontWeight: 400,
                        color: T.red,  
                      }}
                    >
                      *Skipping Uplift will skip enriching user story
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
            borderRadius: "1rem", // 16px
            boxShadow: "0 20px 60px rgba(0,0,0,0.25)",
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

export default ScorerResponse;
