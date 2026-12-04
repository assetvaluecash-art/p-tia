import React, { useState, useMemo, useRef, useEffect } from "react";
import ReactDOM from "react-dom";
import {
  Box,
  Typography,
  Card as MuiCard,
  Tabs,
  Tab,
  Button,
  Tooltip,
  Dialog,
  IconButton,
} from "@mui/material";
import SummarizeOutlinedIcon from "@mui/icons-material/SummarizeOutlined";
import PlayArrowOutlinedIcon from "@mui/icons-material/PlayArrowOutlined";
import HourglassTopIcon from "@mui/icons-material/HourglassTop";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import FileDownloadOutlinedIcon from "@mui/icons-material/FileDownloadOutlined";
import DataObjectOutlinedIcon from "@mui/icons-material/DataObjectOutlined";
import ArticleOutlinedIcon from "@mui/icons-material/ArticleOutlined";
import OpenInFullOutlinedIcon from "@mui/icons-material/OpenInFullOutlined";
import CloseFullscreenOutlinedIcon from "@mui/icons-material/CloseFullscreenOutlined";

import CircularProgress from "@mui/material/CircularProgress";
import Editor from "@monaco-editor/react";
import RagEvalScoreRow from "../../../Chat AI/RagEvalScoreRow";
import AnswerInsightsModal from "../../../Chat AI V2/AnswerInsightsModal";
import { getKBFabricInsights } from "../s2dService";
import ConfidenceTrigger from "../Evaluation Report/ConfidenceTrigger";
import EvaluationReport from "../Evaluation Report/EvaluationReport";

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

const Pill = ({ children, color }) => {
  const map = {
    green: { color: T.green, bg: T.greenBg },
    amber: { color: T.amber, bg: "#fff7ed" },
    blue: { color: T.blue, bg: "#eff6ff" },
    error: { color: T.red, bg: T.redBg },
    purple: { color: T.accent, bg: T.accentBg },
  };
  const c = map[color] || map.amber;
  return (
    <Box
      sx={{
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
    <Typography sx={{ fontWeight: 700 }}>{label}</Typography>
  </Box>
);

const editorTabsSx = {
  borderBottom: `0.0625rem solid ${T.border}`,
  minHeight: "unset",
  mb: 0,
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

const EDITOR_PANEL_HEIGHT = "50vh";

const BDDResponse = ({ apiResponse, updateStatus, storyID }) => {
  const [reportOpen, setReportOpen] = useState(false);
  const [reportData, setReportData] = useState();
  const [fileTab, setFileTab] = useState("feature");
  const [isInsightLoading, setIsInsightLoading] = useState(false);
  const [isCompleting, setIsCompleting] = useState(false);
  const [insightModal, setInsightModal] = useState({ open: false, data: null });
  const editorRef = useRef(null);

  const [isMaximized, setIsMaximized] = useState(false);

  useEffect(() => {
    if (!isMaximized) return;
    const original = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = original;
    };
  }, [isMaximized]);

  const summary = apiResponse?.summary || [];
  const evalData = apiResponse?.evalData || {};

  const [expanded, setExpanded] = useState(false);
  const DEFAULT_VISIBLE_COUNT = 2;
  const hasMore =
    Array.isArray(summary) && summary.length > DEFAULT_VISIBLE_COUNT;
  const visibleSummary =
    Array.isArray(summary) && !expanded
      ? summary.slice(0, DEFAULT_VISIBLE_COUNT)
      : summary;

  const editorContent = useMemo(() => {
    if (fileTab === "feature") {
      return apiResponse?.bdd_resp_json_feature_file ?? "";
    }
    const json = apiResponse?.bdd_resp_json_json_file;
    return json != null ? JSON.stringify(json, null, 2) : "";
  }, [fileTab, apiResponse]);

  const handleDownload = () => {
    const isFeature = fileTab === "feature";
    const content = isFeature
      ? apiResponse?.bdd_resp_json_feature_file
      : (() => {
          const json = apiResponse?.bdd_resp_json_json_file;
          return json != null ? JSON.stringify(json, null, 2) : null;
        })();
    if (!content) return;
    const now = new Date();
    const ts = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}_${String(now.getHours()).padStart(2, "0")}${String(now.getMinutes()).padStart(2, "0")}${String(now.getSeconds()).padStart(2, "0")}`;
    const filename = isFeature
      ? `${String(storyID).toUpperCase()}_BDD_Feature_File_${ts}.feature`
      : `${String(storyID).toUpperCase()}_BDD_Json_${ts}.json`;
    const mimeType = isFeature ? "text/plain" : "application/json";
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCompleteWorkflow = () => {
    if (updateStatus) updateStatus(5, "success");
  };

  const bddFilesPanel = (
    <Box
      sx={{
        flex: { xs: "1 1 100%", md: "1 1 65%" },
        minWidth: 0,
        ...(isMaximized && {
          position: "fixed",
          top: 0,
          left: 0,
          width: "100vw",
          height: "100vh",
          zIndex: 1200,
          background: T.bg,
          p: 2,
          overflowY: "auto",
        }),
      }}
    >
      <Card
        style={{
          p: 0,
          overflow: "hidden",
          ...(isMaximized && {
            height: "100%",
            display: "flex",
            flexDirection: "column",
          }),
        }}
      >
        <Box
          sx={{
            px: 2,
            pt: 1.5,
            pb: 0,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
            <DataObjectOutlinedIcon
              sx={{ color: T.accent, fontSize: "1.35rem" }}
            />
            <Typography sx={{ fontWeight: 700 }}>BDD Output Files</Typography>
            <Box
              sx={{
                fontSize: "0.725rem",
                px: 1,
                py: 0.3,
                borderRadius: "0.4125rem",
                background: T.accentBg,
                color: T.accent,
                fontWeight: 700,
                border: `0.0625rem solid ${T.accent}`,
                ml: 0.5,
              }}
            >
              READ-ONLY
            </Box>
          </Box>

          <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
            <Button
              variant="outlined"
              size="small"
              onClick={handleDownload}
              startIcon={<FileDownloadOutlinedIcon sx={{ fontSize: "1rem" }} />}
              sx={{
                fontSize: "0.85rem",
                fontWeight: 600,
                borderColor: T.accent,
                color: T.accent,
                borderRadius: "0.5375rem",
                px: 1.5,
                py: 0.5,
                textTransform: "none",
                "&:hover": {
                  background: T.accentBg,
                  borderColor: T.accent,
                },
              }}
            >
              Download {fileTab === "feature" ? ".feature" : ".json"}
            </Button>
            <Tooltip title={isMaximized ? "Exit fullscreen" : "Maximize"}>
              <IconButton
                onClick={() => setIsMaximized((prev) => !prev)}
                sx={{
                  border: `0.0625rem solid ${T.border}`,
                  borderRadius: "0.6rem",
                  width: 32,
                  height: 32,
                }}
              >
                {isMaximized ? (
                  <CloseFullscreenOutlinedIcon sx={{ fontSize: "1.35rem" }} />
                ) : (
                  <OpenInFullOutlinedIcon sx={{ fontSize: "1.35rem" }} />
                )}
              </IconButton>
            </Tooltip>
          </Box>
        </Box>

        <Tabs
          value={fileTab}
          onChange={(_, val) => {
            setFileTab(val);
          }}
          sx={{
            ...editorTabsSx,
            px: 1,
            mt: 1,
            background: "#f8f9fa",
            borderBottom: `0.0625rem solid ${T.border}`,
          }}
        >
          <Tab
            value="feature"
            label={
              <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
                <ArticleOutlinedIcon sx={{ fontSize: "1.0375rem" }} />
                <span>Feature</span>
              </Box>
            }
            sx={{ fontSize: "0.85rem", textTransform: "none" }}
          />
          <Tab
            value="json"
            label={
              <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
                <DataObjectOutlinedIcon sx={{ fontSize: "1.0375rem" }} />
                <span>Json</span>
              </Box>
            }
            sx={{ fontSize: "0.85rem", textTransform: "none" }}
          />
        </Tabs>

        <Box
          sx={{
            borderRadius: "0 0 0.725rem 0.725rem",
            overflow: "hidden",
            border: `0.0625rem solid #2d2d2d`,
            borderTop: "none",
            ...(isMaximized && { flex: 1, minHeight: 0 }),
          }}
        >
          <Editor
            height={isMaximized ? "100%" : EDITOR_PANEL_HEIGHT}
            language={fileTab === "feature" ? "gherkin" : "json"}
            value={editorContent}
            theme="gherkin-dark"
            options={{
              readOnly: true,
              minimap: { enabled: false },
              fontSize:
                typeof window !== "undefined"
                  ? parseFloat(
                      getComputedStyle(document.documentElement).fontSize,
                    ) * 0.8125
                  : 13,
              lineNumbers: "on",
              scrollBeyondLastLine: false,
              wordWrap: "on",
              renderLineHighlight: "all",
              smoothScrolling: true,
              cursorBlinking: "smooth",
              padding: { top: 12, bottom: 12 },
              scrollbar: {
                vertical: "auto",
                horizontal: "auto",
                handleMouseWheel: true,
              },
              overviewRulerLanes: 0,
              fontFamily:
                "'JetBrains Mono', 'Fira Code', 'Cascadia Code', monospace",
              fontLigatures: true,
            }}
            beforeMount={(monaco) => {
              if (
                !monaco.languages.getLanguages().find((l) => l.id === "gherkin")
              ) {
                monaco.languages.register({ id: "gherkin" });
              }

              monaco.languages.setMonarchTokensProvider("gherkin", {
                defaultToken: "",
                tokenizer: {
                  root: [
                    [/@\S+/, "tag"],
                    [
                      /^(\s*)(Feature|Rule|Background|Scenario Outline|Scenario Template|Scenario|Example|Examples)(:)/,
                      ["", "keyword.feature", "delimiter"],
                    ],
                    [/^(\s*)(Given|When|Then|And|But)\b/, ["", "keyword.step"]],
                    [/^(\s*)("""|\|)/, ["", "delimiter.docstring"]],
                    [/\|/, "delimiter.table"],
                    [/<[^>]+>/, "variable"],
                    [/"[^"]*"/, "string"],
                    [/#.*$/, "comment"],
                    [/\b\d+(\.\d+)?\b/, "number"],
                  ],
                },
              });

              monaco.editor.defineTheme("gherkin-dark", {
                base: "vs-dark",
                inherit: true,
                rules: [
                  {
                    token: "keyword.feature",
                    foreground: "C792EA",
                    fontStyle: "bold",
                  },
                  {
                    token: "keyword.step",
                    foreground: "82AAFF",
                    fontStyle: "bold",
                  },
                  { token: "tag", foreground: "F78C6C" },
                  { token: "string", foreground: "C3E88D" },
                  { token: "variable", foreground: "FFCB6B" },
                  {
                    token: "comment",
                    foreground: "546E7A",
                    fontStyle: "italic",
                  },
                  { token: "delimiter.table", foreground: "89DDFF" },
                  { token: "delimiter.docstring", foreground: "546E7A" },
                  { token: "number", foreground: "F78C6C" },
                ],
                colors: {
                  "editor.background": "#1e1e1e",
                },
              });
            }}
            onMount={(editor) => {
              editorRef.current = editor;
            }}
          />
        </Box>
      </Card>
    </Box>
  );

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
      <Box
        sx={{
          mb: 2,
          display: "flex",
          gap: 2,
          alignItems: "flex-start",
          flexWrap: { xs: "wrap", md: "nowrap" },
        }}
      >
        <Box sx={{ flex: { xs: "1 1 100%", md: "0 0 35%" }, minWidth: 0 }}>
          <Card
            style={{
              borderLeft: `0.0625rem solid ${T.green}`,
              pt: 2,
            }}
          >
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
              <Box sx={{ display: "flex", alignItems: "center" }}>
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
                      "& .MuiCircularProgress-circle": { stroke: T.green },
                    }}
                  />
                ) : (
                  <InfoOutlinedIcon
                    sx={{ color: T.green }}
                    className="cursor-pointer ms-2"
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

        {!isMaximized && bddFilesPanel}
      </Box>

      {isMaximized && ReactDOM.createPortal(bddFilesPanel, document.body)}

      <Box
        sx={{
          position: "sticky",
          bottom: -1,
          display: "flex",
          justifyContent: "flex-end",
          gap: 1,
          mt: 2,
          pt: 1,
          pb: 1,
          background: T.bg,
          zIndex: 10,
          borderTop: `0.0625rem solid ${T.border}`,
        }}
      >
        <Button
          variant="text"
          onClick={handleCompleteWorkflow}
          disabled={isCompleting}
          startIcon={
            isCompleting ? (
              <HourglassTopIcon sx={{ fontSize: "1.225rem" }} />
            ) : (
              <PlayArrowOutlinedIcon sx={{ fontSize: "1.225rem" }} />
            )
          }
          sx={{
            pr: 2,
            backgroundColor: isCompleting ? "#d1d5db" : "success.main",
            color: isCompleting ? "#6b7280" : "white",
            "&:hover": {
              backgroundColor: isCompleting ? "#d1d5db" : "#3ea363",
            },
          }}
        >
          {isCompleting ? "Completing Workflow..." : "Complete Workflow"}
        </Button>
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

export default BDDResponse;
