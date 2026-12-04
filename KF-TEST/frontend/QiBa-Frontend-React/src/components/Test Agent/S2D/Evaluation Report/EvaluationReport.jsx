import React, { useEffect, useState } from "react";
import {
  Box,
  Typography,
  Card as MuiCard,
  Chip,
  IconButton,
  LinearProgress,
  Divider,
  Skeleton,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import StarRoundedIcon from "@mui/icons-material/StarRounded";
import AssessmentOutlinedIcon from "@mui/icons-material/AssessmentOutlined";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import AccountTreeOutlinedIcon from "@mui/icons-material/AccountTreeOutlined";
import AssignmentTurnedInOutlinedIcon from "@mui/icons-material/AssignmentTurnedInOutlined";
import GpsFixedOutlinedIcon from "@mui/icons-material/GpsFixedOutlined";
import ShieldOutlinedIcon from "@mui/icons-material/ShieldOutlined";
import SearchOutlinedIcon from "@mui/icons-material/SearchOutlined";
import GraphicEqOutlinedIcon from "@mui/icons-material/GraphicEqOutlined";
import { getEvaluationReport } from "../s2dService";

//  Response from API shud be like

// {  "summary": "Mode C response",  "value": {    "answer_scores": {      "coherence": {        "explanation": "Clear structure and logical flow",        "rating": "high",        "score": 0.88       },
//       "completeness": {        "explanation": "Missing one optional disclaimer from context",        "rating": "medium",        "score": 0.75       },
//       "conciseness": {        "explanation": "Appropriately brief and focused answer",        "rating": "high",        "score": 0.82       },
//       "faithfulness": {        "explanation": "Fully grounded in provided policy text",        "rating": "high",        "score": 0.9       },
//       "relevancy": {        "explanation": "Directly answers SWIFT code question asked",        "rating": "high",        "score": 0.85       }
//     },
//     "embedding_metrics": {      "answer_context_consistency": {        "rating": "medium",        "score": 0.78       },
//       "encoder_model": "snowflake-arctic-embed-l-v2.0",      "method": "mean_cosine_l2_normalized"     },
//     "metadata": {      "context_provided": true,      "evaluation_time_sec": 4.2,      "ground_truth_provided": true,      "judge_model": "deepseek-v3.1:671b-cloud",      "timestamp": "2025-03-07T12:00:00Z"     },
//     "observations": [      {
//         "text": "Answer is well-grounded in retrieved context",        "type": "strength"       },
//       {
//         "text": "Consider expanding on disclaimer from context",        "type": "note"       }
//     ],
//     "overall_rating": "high",    "overall_score": 0.85,    "retrieval_scores": {      "context_precision": {        "rating": "high",        "score": 0.8       },
//       "context_recall": {        "rating": "high",        "score": 0.9       }
//     }
//   }
// }

// `normalizeEvaluationReport` below adapts that into the UI standards to avoid future json change

const toTitleCase = (str) => {
  if (typeof str !== "string" || str.trim().length === 0) return undefined;
  return str.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
};

export const normalizeEvaluationReport = (raw) => {
  if (!raw || typeof raw !== "object") return {};
  const value = raw.eval_response || raw || {};

  const answerScoresObj = value.answer_scores || {};
  const answer_scores = Object.keys(answerScoresObj).map((key) => {
    const item = answerScoresObj[key] || {};
    return {
      key,
      dimension: toTitleCase(key),
      description: item.explanation,
      rating: toTitleCase(item.rating),
      score: item.score,
    };
  });

  const consistency = value.embedding_metrics?.answer_context_consistency || {};

  return {
    mode_label: raw.summary,
    overall_score: value.overall_score,
    overall_rating: toTitleCase(value.overall_rating),
    overall_summary: value.overall_summary,
    answer_quality: {
      score: value.overall_score,
      rating: toTitleCase(value.overall_rating),
    },
    answer_scores,
    embedding_metrics: {
      label: "Answer-Context Consistency",
      score: consistency.score,
      rating: toTitleCase(consistency.rating),
      method: value.embedding_metrics?.method,
      encoder_model: value.embedding_metrics?.encoder_model,
    },
  };
};

export const fetchEvaluationReportData = async (eval_id, url) => {
  if (!eval_id) {
    throw new Error("No evaluation ID provided.");
  }
  const response = await getEvaluationReport(eval_id, url);
  return normalizeEvaluationReport(response);
};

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

const ratingColorMap = {
  High: { color: T.green, bg: T.greenBg, border: T.greenMid },
  Medium: { color: T.amber, bg: T.amberBg, border: "#FCD34D" },
  Low: { color: T.red, bg: T.redBg, border: "#FCA5A5" },
};

const getScoreColor = (score) => {
  const val = score == null ? 0 : score;
  if (val < 0.25) return ratingColorMap.Low;
  if (val <= 0.75) return ratingColorMap.Medium;
  return ratingColorMap.High;
};

const DIMENSION_ICON_MAP = {
  coherence: AccountTreeOutlinedIcon,
  completeness: AssignmentTurnedInOutlinedIcon,
  conciseness: GpsFixedOutlinedIcon,
  faithfulness: ShieldOutlinedIcon,
  relevancy: SearchOutlinedIcon,
};

const Card = ({ children, style }) => (
  <MuiCard
    sx={{
      p: 2,
      borderRadius: "12px",
      background: T.surface,
      border: `1px solid ${T.border}`,
      boxShadow: "0 1px 2px rgba(0,0,0,0.05)",
      ...style,
    }}
  >
    {children}
  </MuiCard>
);

const RatingChip = ({ rating, score }) => {
  const c = getScoreColor(score);
  return (
    <Chip
      label={rating || "-"}
      size="small"
      sx={{
        fontSize: 11,
        fontWeight: 700,
        height: 22,
        background: c.bg,
        color: c.color,
        border: `1px solid ${c.border}`,
        "& .MuiChip-label": { px: 1 },
      }}
    />
  );
};

const ScoreRing = ({ score = 0, rating, size = 108, thickness = 9 }) => {
  const c = getScoreColor(score);
  const pct = Math.max(0, Math.min(1, score)) * 100;

  return (
    <Box
      sx={{
        position: "relative",
        width: size,
        height: size,
        borderRadius: "50%",
        flexShrink: 0,
        background: `conic-gradient(${c.color} ${pct}%, ${T.border} ${pct}% 100%)`,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Box
        sx={{
          width: size - thickness * 2,
          height: size - thickness * 2,
          borderRadius: "50%",
          background: T.surface,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Typography
          sx={{ fontSize: 22, fontWeight: 800, color: T.text, lineHeight: 1 }}
        >
          {score != null ? score.toFixed(2) : "-"}
        </Typography>
        <Typography sx={{ fontSize: 11, color: T.subtle, fontWeight: 600 }}>
          / 1.00
        </Typography>
      </Box>
    </Box>
  );
};

const ScoreBar = ({ score = 0, rating, height = 6 }) => {
  const c = getScoreColor(score);
  const safeScore =
    typeof score === "number" && !Number.isNaN(score) ? score : 0;
  const pct = Math.max(0, Math.min(1, safeScore)) * 100;
  return (
    <LinearProgress
      variant="determinate"
      value={pct}
      sx={{
        height,
        borderRadius: 4,
        background: T.border,
        "& .MuiLinearProgress-bar": {
          borderRadius: 4,
          background: c.color,
        },
      }}
    />
  );
};

const AnswerScoreRow = ({ item, isLast }) => {
  const Icon = DIMENSION_ICON_MAP[item.key] || AssignmentTurnedInOutlinedIcon;
  return (
    <Box
      sx={{
        display: "grid",
        gridTemplateColumns: "minmax(0, 1.4fr) 90px minmax(120px, 1fr)",
        alignItems: "center",
        gap: 2,
        py: 1.5,
        borderBottom: isLast ? "none" : `1px solid ${T.border}`,
      }}
    >
      <Box
        sx={{
          display: "flex",
          alignItems: "flex-start",
          gap: 1.25,
          minWidth: 0,
          paddingRight: 0,
        }}
      >
        <Box
          sx={{
            width: 30,
            height: 30,
            borderRadius: "8px",
            background: T.accentBg,
            border: `1px solid ${T.accentMid}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
            mt: 0.25,
          }}
        >
          <Icon sx={{ fontSize: 15, color: T.accent }} />
        </Box>
        <Box sx={{ minWidth: 0 }}>
          <Typography sx={{ fontSize: "0.94375rem", fontWeight: 700, color: T.text }}>
            {item.dimension || "-"}
          </Typography>
          <Typography sx={{ fontSize: "0.81875rem", color: T.muted, mt: 0.25 }}>
            {item.description || "-"}
          </Typography>
        </Box>
      </Box>

      <RatingChip rating={item.rating} score={item.score} />

      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          gap: 1.5,
          width: "100%",
        }}
      >
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <ScoreBar score={item.score} rating={item.rating} height={4} />
        </Box>
        <Typography
          sx={{
            fontSize: "0.88125rem",
            fontWeight: 700,
            color: T.text,
            flexShrink: 0,
            ml: 2,
          }}
        >
          {item.score != null ? item.score.toFixed(2) : "-"}
        </Typography>
      </Box>
    </Box>
  );
};

const SectionHeader = ({ icon: Icon, title, tooltip }) => (
  <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1.5 }}>
    <Box
      sx={{
        width: 26,
        height: 26,
        borderRadius: "7px",
        background: T.accentBg,
        border: `1px solid ${T.accentMid}`,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Icon sx={{ fontSize: 14, color: T.accent }} />
    </Box>
    <Typography sx={{ fontSize: "0.94375rem", fontWeight: 700, color: T.text }}>
      {title}
    </Typography>
    {tooltip && (
      <InfoOutlinedIcon sx={{ fontSize: 14, color: T.subtle, ml: -0.25 }} />
    )}
  </Box>
);

const EvaluationReport = ({ data, onClose }) => {
  const wrapperSx = {
    background: T.surface,
    borderRadius: "16px",
    border: `1px solid ${T.border}`,
    p: 3,
    maxWidth: 900,
    maxHeight: "90vh",
    overflowY: "auto",
    scrollbarWidth: "none",
    msOverflowStyle: "none",
    "&::-webkit-scrollbar": { display: "none" },
    fontFamily: "'DM Sans', system-ui, sans-serif !important",
    "& *": { fontFamily: "'DM Sans', system-ui, sans-serif !important" },
  };

  if (!data || typeof data !== "object") {
    return (
      <Box sx={wrapperSx}>
        <Typography
          sx={{ fontSize: 13, color: T.subtle, textAlign: "center", py: 4 }}
        >
          No evaluation data available.
        </Typography>
      </Box>
    );
  }

  const {
    mode_label,
    overall_score,
    overall_rating,
    overall_summary,
    answer_quality,
    answer_scores = [],
    embedding_metrics,
  } = data;

  const showEmbeddingMetrics =
    embedding_metrics &&
    Object.entries(embedding_metrics).some(
      ([key, value]) => key !== "label" && value != null,
    );

  return (
    <Box sx={wrapperSx}>
      {/* Header Part */}
      <Box
        sx={{
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "space-between",
          mb: 1,
        }}
      >
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
          <Box
            sx={{
              width: 38,
              height: 38,
              borderRadius: "10px",
              background: T.accentBg,
              border: `1px solid ${T.accentMid}`,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <AssessmentOutlinedIcon sx={{ fontSize: 19, color: T.accent }} />
          </Box>
          <Box>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
              <Typography sx={{ fontSize: 18, fontWeight: 800, color: T.text }}>
                Evaluation Report
              </Typography>
              <Chip
                label={`Overall: ${overall_rating || "-"}`}
                size="small"
                sx={{
                  fontSize: 11,
                  fontWeight: 700,
                  height: 22,
                  background: getScoreColor(overall_score).bg,
                  color: getScoreColor(overall_score).color,
                  border: `1px solid ${getScoreColor(overall_score).border}`,
                }}
              />
            </Box>
            <Typography sx={{ fontSize: "0.88125rem", color: T.muted, mt: 0.25 }}>
              {mode_label || "-"}
            </Typography>
          </Box>
        </Box>

        {onClose && (
          <IconButton size="small" onClick={onClose} sx={{ color: T.muted }}>
            <CloseIcon fontSize="small" />
          </IconButton>
        )}
      </Box>

      {/* Top summary Part */}
      <Card style={{ marginBottom: 1 }}>
        <Box sx={{ display: "flex", alignItems: "center" }}>
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 2.5,
              flex: "1.7 1 0%",
              minWidth: 0,
              pr: 3,
            }}
          >
            <ScoreRing score={overall_score} rating={overall_rating} />
            <Box sx={{ minWidth: 0 }}>
              <Box
                sx={{ display: "flex", alignItems: "center", gap: 1, mb: 0.75 }}
              >
                <Typography
                  sx={{ fontSize: 14, fontWeight: 700, color: T.text }}
                >
                  Overall Rating
                </Typography>
                <RatingChip rating={overall_rating} score={overall_score} />
              </Box>
              <Typography
                sx={{ fontSize: "0.88125rem", color: T.muted, lineHeight: 1.5 }}
              >
                {overall_summary ||
                  "The answer is well grounded in context and provides a direct, relevant response"}
              </Typography>
            </Box>
          </Box>

          <Divider
            orientation="vertical"
            flexItem
            sx={{ borderColor: T.border, mx: 1 }}
          />

          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 1.5,
              flex: "1 1 0%",
              minWidth: 0,
              pl: 3,
            }}
          >
            <Box
              sx={{
                width: 40,
                height: 40,
                borderRadius: "50%",
                background: getScoreColor(answer_quality?.score).bg,
                border: `1px solid ${getScoreColor(answer_quality?.score).border}`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              <StarRoundedIcon
                sx={{
                  fontSize: 20,
                  color: getScoreColor(answer_quality?.score).color,
                }}
              />
            </Box>
            <Box sx={{ minWidth: 0 }}>
              <Typography
                sx={{
                  fontSize: "0.88125rem",
                  color: T.muted,
                  fontWeight: 600,
                  mb: 0.25,
                }}
              >
                Answer Quality
              </Typography>
              <Typography
                sx={{
                  fontSize: 20,
                  fontWeight: 800,
                  color: T.text,
                  lineHeight: 1.1,
                }}
              >
                {answer_quality?.score != null
                  ? answer_quality.score.toFixed(2)
                  : "-"}
                <Typography
                  component="span"
                  sx={{ fontSize: 12, color: T.subtle, fontWeight: 600 }}
                >
                  {" "}
                  / 1.00
                </Typography>
              </Typography>
              <Typography
                sx={{
                  fontSize: 12,
                  fontWeight: 700,
                  color: getScoreColor(answer_quality?.score).color,
                  mt: 0.25,
                }}
              >
                {answer_quality?.rating || "-"}
              </Typography>
            </Box>
          </Box>
        </Box>
      </Card>

      {/* Detail panels */}
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: showEmbeddingMetrics ? "1.4fr 1fr" : "1fr",
          gap: 1.5,
        }}
      >
        <Card>
          <SectionHeader
            icon={AssessmentOutlinedIcon}
            title="Answer Scores"
            tooltip
          />
          <Divider sx={{ mb: 0.5, borderColor: T.border }} />
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: "minmax(0, 1.6fr) 90px minmax(120px, 1fr)",
              gap: 2,
              pt: 1,
              pb: 0.5,
            }}
          >
            <Typography
              sx={{
                fontSize: "0.75625rem",
                fontWeight: 700,
                color: T.subtle,
                textTransform: "uppercase",
                letterSpacing: ".4px",
              }}
            >
              Dimension
            </Typography>
            <Typography
              sx={{
                fontSize: "0.75625rem",
                fontWeight: 700,
                color: T.subtle,
                textTransform: "uppercase",
                letterSpacing: ".4px",
              }}
            >
              Rating
            </Typography>
            <Typography
              sx={{
                fontSize: "0.75625rem",
                fontWeight: 700,
                color: T.subtle,
                textTransform: "uppercase",
                letterSpacing: ".4px",
                textAlign: "right",
              }}
            >
              Score
            </Typography>
          </Box>
          {answer_scores.length === 0 && (
            <Typography
              sx={{ fontSize: 12, color: T.subtle, py: 2, textAlign: "center" }}
            >
              No answer score data available.
            </Typography>
          )}
          {answer_scores.map((item, idx) => (
            <AnswerScoreRow
              key={item.key || item.dimension || idx}
              item={item}
              isLast={idx === answer_scores.length - 1}
            />
          ))}
        </Card>

        {showEmbeddingMetrics && (
          <Card>
            <SectionHeader
              icon={GraphicEqOutlinedIcon}
              title="Embedding Metrics"
              tooltip
            />
            <Divider sx={{ mb: 2, borderColor: T.border }} />

            <Box
              sx={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                mb: 1,
              }}
            >
              <Typography
                sx={{ fontSize: "0.88125rem", fontWeight: 700, color: T.text }}
              >
                {embedding_metrics?.label || "-"}
              </Typography>
              <RatingChip
                rating={embedding_metrics?.rating}
                score={embedding_metrics?.score}
              />
            </Box>

            <ScoreBar
              score={embedding_metrics?.score}
              rating={embedding_metrics?.rating}
            />

            <Typography
              sx={{
                fontSize: 13,
                fontWeight: 800,
                color: T.text,
                mt: 1,
                mb: 2,
              }}
            >
              {embedding_metrics?.score != null
                ? embedding_metrics.score.toFixed(2)
                : "-"}
              <Typography
                component="span"
                sx={{ fontSize: "0.81875rem", color: T.subtle, fontWeight: 600 }}
              >
                {" "}
                / 1.00
              </Typography>
            </Typography>
          </Card>
        )}
      </Box>

      {/* Footer note */}
      <Typography
        sx={{ fontSize: 11, color: T.subtle, textAlign: "center", mt: 1 }}
      >
        Scores range from 0 to 1, where 1 is the best score.
      </Typography>
    </Box>
  );
};

export default EvaluationReport;
