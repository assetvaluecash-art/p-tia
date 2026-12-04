import React, { useState, useMemo, useEffect, useRef } from "react";
import ReactDOM from "react-dom";
import {
  Box,
  Card as MuiCard,
  Typography,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TablePagination,
  IconButton,
  Tooltip,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Checkbox,
  FormControlLabel,
  FormGroup,
  Chip,
  Paper,
  InputAdornment,
  Menu,
  MenuItem,
  Divider,
  Select,
  FormControl,
  InputLabel,
  Alert,
  Snackbar,
} from "@mui/material";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import AddIcon from "@mui/icons-material/Add";
import SearchIcon from "@mui/icons-material/Search";
import CloseIcon from "@mui/icons-material/Close";
import ViewColumnOutlinedIcon from "@mui/icons-material/ViewColumnOutlined";
import OpenInFullOutlinedIcon from "@mui/icons-material/OpenInFullOutlined";
import CloseFullscreenOutlinedIcon from "@mui/icons-material/CloseFullscreenOutlined";
import PlayArrowOutlinedIcon from "@mui/icons-material/PlayArrowOutlined";
import HourglassTopIcon from "@mui/icons-material/HourglassTop";
import SummarizeOutlinedIcon from "@mui/icons-material/SummarizeOutlined";
import DownloadIcon from "@mui/icons-material/Download";
import CheckIcon from "@mui/icons-material/Check";
import XLSX from "xlsx-js-style";
import RagEvalScoreRow from "../../../Chat AI/RagEvalScoreRow";
import SaveOutlinedIcon from "@mui/icons-material/SaveOutlined";
import { saveTestScenarios } from "../s2dService";
import { showAlert } from "../../../../common/AlertMessage";
import AnswerInsightsModal from "../../../Chat AI V2/AnswerInsightsModal";
import { getKBFabricInsights } from "../s2dService";
import CircularProgress from "@mui/material/CircularProgress";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import ConfidenceTrigger from "../Evaluation Report/ConfidenceTrigger";

import EvaluationReport from "../Evaluation Report/EvaluationReport";
import UndoIcon from "@mui/icons-material/Undo";

const EVAL_FLAG = import.meta.env.VITE_SHOW_EVAL_S2D?.trim() === "true";
const PURPLE = "#7c3aed";
const LIGHT_PURPLE = "#F5F3FF";
const BORDER = "#e2e8f0";
const MUTED = "#94a3b8";

const ORDER_ID_MAP = {
  Story_ID: 1,
  Story_Title: 2,
  Scenario_ID: 3,
  Origin: 4,
  Scenario_Title: 5,
  Scenario_Intent: 6,
  Expected_Outcome: 7,
  Preconditions: 8,
  Key_Business_Rules: 9,
  Module: 10,
  Function: 11,
  Sub_Function: 12,
  Flow_Type: 13,
  Test_Type: 14,
  AC_ID: 15,
  Impact_Reference: 16,
  AC_Text: 17,
  Tier1_risk: 18,
  primary_risk_name: 19,
  Tier1_Reason: 20,
  Tier2_Score: 21,
  Tier2_Defect_History: 22,
  Tier2_Leakage_History: 23,
  repeat_pattern: 24,
  Final_Fused_Risk: 25,
  Fusion_Reason: 26,
  nfr_id: 27,
  notes_assumptions: 28,
};
const ORDER_ID_MAP_DOWNLOAD = {
  ...ORDER_ID_MAP,
  Scenario_Title: 4,
  Scenario_Intent: 5,
  Expected_Outcome: 6,
  Preconditions: 7,
  Key_Business_Rules: 8,
  Module: 9,
  Function: 10,
  Sub_Function: 11,
  Flow_Type: 12,
  Test_Type: 13,
  Origin: 14,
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
const FONT = "'DM Sans', system-ui, sans-serif";

const getRiskColor = (risk) => {
  if (!risk) return {};
  const r = risk.toLowerCase();
  if (r === "critical") return { color: T.red, bg: T.redBg, border: T.red };
  if (r === "high") return { color: T.amber, bg: T.amberBg, border: T.amber };
  if (r === "medium") return { color: T.amber, bg: T.amberBg, border: T.amber };
  if (r === "low") return { color: T.green, bg: T.greenBg, border: T.green };
  return { color: T.muted, bg: "#f3f4f6", border: T.border };
};

const RISK_COLUMNS = ["Tier1_risk", "Final_Fused_Risk"];
const CHIP_COLUMNS = ["Flow_Type", "Test_Type", "Origin", "repeat_pattern"];

const VISIBLE_DATA_COL_COUNT = 6;
const DATA_COL_MIN_WIDTH = 180;

// Fields that are never editable inline (also treated as non-mandatory)
const ALWAYS_DISABLED = [
  "Scenario_ID",
  "AC_Text",
  "Story_ID",
  "Story_Title",
  "Module",
  "Function",
  "Sub_Function",
  "Flow_Type",
  "Test_Type",
  "Origin",
  "Impact_Reference",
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
];

const multilineFields = [
  "Scenario_Intent",
  "Expected_Outcome",
  "Preconditions",
  "AC_Text",
  "Key_Business_Rules",
  "Fusion_Reason",
  "Tier1_Reason",
  "notes_assumptions",
];

//  User-created Scenario_ID: New Change <STORY-ID>-USER-CREATED-SC-001  or 002 dpending on user
const getNextScenarioId = (rows, storyId) => {
  const story = String(storyId || "").trim().toUpperCase();
  const prefix = `${story}-USER-CREATED-SC-`;
  const escapedStory = story.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(
    `^${escapedStory}-USER-CREATED-SC-(\\d+)$`,
    "i",
  );

  let maxNum = 0;
  for (const r of rows || []) {
    const id = String(r.Scenario_ID || "").trim();
    const m = id.match(pattern);
    if (m) maxNum = Math.max(maxNum, parseInt(m[1], 10));
  }

  return `${prefix}${String(maxNum + 1).padStart(3, "0")}`;
};

const emptyRow = (rows, col, storyId) => {
  const blank = col.reduce((acc, c) => ({ ...acc, [c.id]: "" }), {});
  const resolvedStoryId =
    String(storyId || "").trim() ||
    ((rows || []).length > 0 ? String(rows[0].Story_ID || "").trim() : "");
  blank.id = Date.now();
  blank.Scenario_ID = getNextScenarioId(rows, resolvedStoryId);
  blank.is_deleted = false;
  blank.is_edited = false;
  blank.is_user_created = true;
  blank.is_selected = false;
  blank.Story_ID = resolvedStoryId;
  blank.Story_Title =
    (rows || []).length > 0 ? String(rows[0].Story_Title ?? "") : "";
  blank.Origin = "USER_CREATED";
  return blank;
};

const hasDataChanged = (original, updated, col) => {
  const DATA_FIELDS = col.map((c) => c.id);
  return DATA_FIELDS.some(
    (field) => String(original[field] ?? "") !== String(updated[field] ?? ""),
  );
};

const computeIsDirty = (currentRows, original, col) => {
  const originalIds = Object.keys(original);
  if (currentRows.length !== originalIds.length) return true;
  return currentRows.some((r) => {
    const orig = original[r.id];
    if (!orig) return true;
    if (orig.is_deleted !== r.is_deleted) return true;
    if (orig.is_selected !== r.is_selected) return true;
    return hasDataChanged(orig, r, col);
  });
};

// Define which column labels belong to the "green"  group.
const GREEN_GROUP_LABELS = new Set([
  "Origin",
  "AC ID",
  "Impact Reference",
  "AC Text",
  "Tier 1 Risk",
  "Primary Risk Name",
  "Tier 1 Reason",
  "Tier 2 Score",
  "Tier 2 Defect History",
  "Tier 2 Leakage History",
  "Repeat Pattern",
  "Final Fused Risk",
  "Fusion Reason",
  "NFR ID",
  "Notes / Assumptions",
  "Notes Assumptions",
]);

const COLORS = {
  blue: { header: "4472C4", body: "DDEBF7" },
  green: { header: "548235", body: "C6EFCE" },
};

const getGroup = (label) => (GREEN_GROUP_LABELS.has(label) ? "green" : "blue");

const getRowsForDownload = (rows, isDirty, originalData = {}) =>
  rows.filter((r) => {
    if (!isDirty) return !!r.is_selected && !r.is_deleted;
    const orig = originalData[r.id];
    if (!orig) return false;
    return !!orig.is_selected && !orig.is_deleted;
  });

const downloadExcel = (rows, col, storyId, isDirty = false, originalData = {}) => {
  const downloadRows = getRowsForDownload(rows, isDirty, originalData);

  if (downloadRows.length === 0) {
    showAlert("No Data Found For Test Ideas");
    return;
  }

  const excelData = downloadRows.map((row) => {
    const obj = {};
    col.forEach((c) => {
      obj[c.label] = row[c.id] ?? "";
    });
    return obj;
  });

  const worksheet = XLSX.utils.json_to_sheet(excelData, {
    header: col.map((c) => c.label),
  });

  const numRows = downloadRows.length + 1;
  const numCols = col.length;
  const fullRange = {
    s: { r: 0, c: 0 },
    e: { r: numRows - 1, c: numCols - 1 },
  };
  worksheet["!ref"] = XLSX.utils.encode_range(fullRange);

  // Header Style
  for (let C = fullRange.s.c; C <= fullRange.e.c; C++) {
    const cellRef = XLSX.utils.encode_cell({ r: 0, c: C });
    const group = getGroup(col[C]?.label);
    const { header: headerColor } = COLORS[group];

    if (!worksheet[cellRef]) {
      worksheet[cellRef] = { t: "s", v: col[C]?.label ?? "" };
    }

    worksheet[cellRef].s = {
      font: {
        bold: true,
        color: { rgb: "FFFFFF" },
        name: "Calibri",
        sz: 11,
      },
      fill: {
        patternType: "solid",
        fgColor: { rgb: headerColor },
      },
      alignment: {
        horizontal: "center",
        vertical: "center",
        wrapText: true,
      },
      border: {
        top: { style: "thin", color: { rgb: "000000" } },
        bottom: { style: "thin", color: { rgb: "000000" } },
        left: { style: "thin", color: { rgb: "000000" } },
        right: { style: "thin", color: { rgb: "000000" } },
      },
    };
  }

  for (let R = 1; R <= fullRange.e.r; R++) {
    for (let C = fullRange.s.c; C <= fullRange.e.c; C++) {
      const cellRef = XLSX.utils.encode_cell({ r: R, c: C });
      const group = getGroup(col[C]?.label);
      const { body: bodyColor } = COLORS[group];

      if (!worksheet[cellRef]) {
        worksheet[cellRef] = { t: "s", v: "" };
      }

      worksheet[cellRef].s = {
        font: {
          name: "Calibri",
          sz: 11,
          color: { rgb: "000000" },
        },
        fill: {
          patternType: "solid",
          fgColor: { rgb: bodyColor },
        },
        alignment: {
          vertical: "top",
          wrapText: true,
        },
        border: {
          top: { style: "thin", color: { rgb: "000000" } },
          bottom: { style: "thin", color: { rgb: "000000" } },
          left: { style: "thin", color: { rgb: "000000" } },
          right: { style: "thin", color: { rgb: "000000" } },
        },
      };
    }
  }

  worksheet["!cols"] = col.map(() => ({ wch: 25 }));
  worksheet["!rows"] = [{ hpt: 25 }];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Scenarios");

  const wbout = XLSX.write(workbook, { bookType: "xlsx", type: "array" });
  const blob = new Blob([wbout], { type: "application/octet-stream" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  const now = new Date();
  const ts = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}_${String(now.getHours()).padStart(2, "0")}${String(now.getMinutes()).padStart(2, "0")}${String(now.getSeconds()).padStart(2, "0")}`;
  link.download = `${String(storyId).toUpperCase()}_Test_Ideas_${ts}.xlsx`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};
const ColumnSettingsDialog = ({
  open,
  onClose,
  visibleCols,
  onToggle,
  col,
}) => (
  <Dialog
    open={open}
    onClose={onClose}
    maxWidth="xs"
    fullWidth
    PaperProps={{ sx: { borderRadius: "0.75rem", fontFamily: FONT } }}
  >
    <DialogTitle
      sx={{
        fontFamily: FONT,
        fontWeight: 700,
        fontSize: "1rem",
        borderBottom: `0.0625rem solid ${T.border}`,
        pb: 1.5,
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
      }}
    >
      <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
        <ViewColumnOutlinedIcon sx={{ color: T.blue, fontSize: "1.35rem" }} />
        Manage Columns
      </Box>
      <IconButton size="small" onClick={onClose}>
        <CloseIcon sx={{ fontSize: "1.35rem" }} />
      </IconButton>
    </DialogTitle>

    <DialogContent
      sx={{
        pt: 2,
        scrollbarWidth: "none",
        "&::-webkit-scrollbar": { display: "none" },
      }}
    >
      <Box
        sx={{
          display: "flex",
          justifyContent: "flex-start",
          mb: 1.5,
        }}
      >
        <Button
          size="small"
          onClick={() => {
            if (visibleCols.length === col.length) {
              col.forEach((c) => {
                if (visibleCols.includes(c.id)) {
                  onToggle(c.id);
                }
              });
            } else {
              col.forEach((c) => {
                if (!visibleCols.includes(c.id)) {
                  onToggle(c.id);
                }
              });
            }
          }}
          sx={{
            fontFamily: FONT,
            fontWeight: 600,
            fontSize: "0.85rem",
            textTransform: "none",
            color: T.blue,
          }}
        >
          {visibleCols.length === col.length ? "Deselect All" : "Select All"}
        </Button>
      </Box>

      <FormGroup>
        {col.map((c) => (
          <FormControlLabel
            key={c.id}
            control={
              <Checkbox
                size="small"
                checked={visibleCols.includes(c.id)}
                onChange={() => onToggle(c.id)}
                sx={{
                  color: T.blue,
                  "&.Mui-checked": { color: T.blue },
                }}
              />
            }
            label={
              <Typography sx={{ fontSize: "0.9125rem", fontFamily: FONT }}>
                {c.label}
              </Typography>
            }
          />
        ))}
      </FormGroup>
    </DialogContent>
    <DialogActions
      sx={{ px: 3, py: 2, borderTop: `0.0625rem solid ${T.border}` }}
    >
      <Button
        onClick={onClose}
        sx={{
          fontFamily: FONT,
          fontWeight: 600,
          color: T.text,
          borderRadius: "0.5rem",
        }}
      >
        Done
      </Button>
    </DialogActions>
  </Dialog>
);

const DeleteDialog = ({ open, onClose, onConfirm, row, isSaving }) => (
  <Dialog
    open={open}
    onClose={onClose}
    maxWidth="xs"
    fullWidth
    PaperProps={{ sx: { borderRadius: "0.75rem", fontFamily: FONT } }}
  >
    <DialogTitle
      sx={{ fontFamily: FONT, fontWeight: 700, fontSize: "1rem" }}
    >
      Mark as Deleted
    </DialogTitle>
    <DialogContent>
      <Typography
        sx={{ fontFamily: FONT, fontSize: "0.9125rem", color: T.muted }}
      >
        Are you sure you want to mark{" "}
        <strong style={{ color: T.text }}>
          {row?.Scenario_ID} — {row?.Scenario_Title}
        </strong>{" "}
        as deleted? The row will remain visible but be flagged as deleted.
      </Typography>
    </DialogContent>
    <DialogActions sx={{ px: 3, py: 2, gap: 1 }}>
      <Button
        onClick={onClose}
        disabled={isSaving}
        sx={{
          fontFamily: FONT,
          fontWeight: 600,
          color: T.muted,
          borderRadius: "0.5rem",
        }}
      >
        Cancel
      </Button>
      <Button
        onClick={onConfirm}
        variant="contained"
        disabled={isSaving}
        sx={{
          fontFamily: FONT,
          fontWeight: 700,
          borderRadius: "0.5rem",
          boxShadow: "none",
          backgroundColor: T.red,
          "&:hover": { backgroundColor: T.red },
        }}
      >
        {isSaving ? "Saving…" : "Mark Deleted"}
      </Button>
    </DialogActions>
  </Dialog>
);

const CellValue = ({ colId, value }) => {
  if (!value && value !== 0)
    return <span style={{ color: T.muted, fontSize: "0.85rem" }}>—</span>;

  if (RISK_COLUMNS.includes(colId)) {
    const c = getRiskColor(String(value));
    return (
      <Box
        sx={{
          display: "inline-flex",
          px: 1,
          py: 0.3,
          borderRadius: "0.375rem",
          fontSize: "0.7875rem",
          fontWeight: 700,
          color: c.color,
          background: c.bg,
          border: `0.0625rem solid ${c.border}`,
        }}
      >
        {value}
      </Box>
    );
  }

  if (CHIP_COLUMNS.includes(colId)) {
    return (
      <Chip
        label={value}
        size="small"
        sx={{
          fontSize: "0.7875rem",
          fontWeight: 600,
          height: 22,
          backgroundColor: T.blueBg,
          color: T.blue,
          border: `0.0625rem solid ${T.blue}`,
          fontFamily: FONT,
        }}
      />
    );
  }

  if (colId === "Tier2_Score") {
    const score = Number(value);
    const color = score >= 8 ? T.red : score >= 5 ? T.amber : T.green;
    return (
      <Box
        sx={{
          display: "inline-flex",
          width: 28,
          height: 28,
          // borderRadius: "50%",
          alignItems: "center",
          justifyContent: "center",
          fontSize: "0.85rem",
          fontWeight: 700,
          color,
          // border: `2px solid ${color}`,
          // background: color + "18",
        }}
      >
        {value}
      </Box>
    );
  }

  if (colId === "Scenario_ID") {
    return (
      <span style={{ fontSize: "0.9125rem", color: T.text, lineHeight: 1.5 }}>
        {String(value).toUpperCase()}
      </span>
    );
  }

  return (
    <span style={{ fontSize: "0.9125rem", color: T.text, lineHeight: 1.5 }}>
      {String(value)}
    </span>
  );
};

const StatusBadge = ({ label, color, bg, border }) => (
  <Box
    sx={{
      display: "inline-flex",
      alignItems: "center",
      px: 0.8,
      py: 0.2,
      borderRadius: "0.25rem",
      fontSize: "0.725rem",
      fontWeight: 700,
      color,
      background: bg,
      border: `0.0625rem solid ${border}`,
      letterSpacing: "0.01875rem",
      whiteSpace: "nowrap",
    }}
  >
    {label}
  </Box>
);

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

const normaliseRows = (rawRows) =>
  rawRows.map((r) => ({
    ...r,
    is_deleted: r.is_deleted ?? false,
    is_edited: r.is_edited ?? false,
    is_user_created: r.is_user_created ?? false,
    is_selected: r.is_selected ?? false,
  }));

// Inline editable cell
const InlineCell = ({ colId, value, onChange, acMap, acOptions }) => {
  const isDisabled = ALWAYS_DISABLED.includes(colId);

  // AC_ID gets a select
  if (colId === "AC_ID") {
    return (
      <FormControl size="small" fullWidth sx={{ minWidth: 100 }}>
        <Select
          value={value || ""}
          onChange={(e) => {
            onChange(colId, e.target.value);
            if (acMap[e.target.value] !== undefined) {
              onChange("AC_Text", acMap[e.target.value] || "");
            }
          }}
          displayEmpty
          sx={{
            fontSize: "0.85rem",
            fontFamily: FONT,
            borderRadius: "0.375rem",
            "& .MuiOutlinedInput-notchedOutline": { borderColor: T.border2 },
            "&:hover .MuiOutlinedInput-notchedOutline": { borderColor: T.blue },
            "&.Mui-focused .MuiOutlinedInput-notchedOutline": {
              borderColor: T.blue,
            },
          }}
        >
          <MenuItem
            value=""
            sx={{ fontSize: "0.85rem", fontFamily: FONT, color: T.muted }}
          >
            <em>Select</em>
          </MenuItem>
          {acOptions.map((acId) => (
            <MenuItem
              key={acId}
              value={acId}
              sx={{ fontSize: "0.85rem", fontFamily: FONT }}
            >
              {acId}
            </MenuItem>
          ))}
        </Select>
      </FormControl>
    );
  }

  // Read-only display cell (disabled fields that are still visible)
  if (isDisabled) {
    return (
      <span style={{ fontSize: "0.85rem", color: T.muted, fontFamily: FONT }}>
        {value || "—"}
      </span>
    );
  }

  // Editable text field
  return (
    <TextField
      value={value || ""}
      onChange={(e) => onChange(colId, e.target.value)}
      size="small"
      multiline={multilineFields.includes(colId)}
      minRows={multilineFields.includes(colId) ? 2 : undefined}
      fullWidth
      sx={{
        minWidth: 120,
        "& .MuiOutlinedInput-root": {
          fontSize: "0.85rem",
          fontFamily: FONT,
          borderRadius: "0.375rem",
          backgroundColor: T.surface,
          "& fieldset": { borderColor: T.border2 },
          "&:hover fieldset": { borderColor: T.blue },
          "&.Mui-focused fieldset": {
            borderColor: T.blue,
            borderWidth: "0.09375rem",
          },
        },
      }}
    />
  );
};

const TestIdeasResponse = ({
  data = [],
  col = [],
  evalData = {},
  summary = [],
  updateStatus,
  s2dStorySrNo,
  emailId,
  editable = true,
  insight_id,
  eval_id,
  storyId,
}) => {
  const [expanded, setExpanded] = useState(false);
  const DEFAULT_VISIBLE_COUNT = 2;
  const hasMore =
    Array.isArray(summary) && summary.length > DEFAULT_VISIBLE_COUNT;
  const visibleSummary =
    Array.isArray(summary) && !expanded
      ? summary.slice(0, DEFAULT_VISIBLE_COUNT)
      : summary;
  const originalDataRef = useRef({});
  const tableContainerRef = useRef(null);
  const bottomRef = useRef(null);

  const preAddVisibleColsRef = useRef(null);
  const wasSelectedBeforeDeleteRef = useRef({});

  const [insightModal, setInsightModal] = useState({
    open: false,
    data: null,
  });
  const [isInsightLoading, setIsInsightLoading] = useState(false);

  const [reportOpen, setReportOpen] = useState(false);
  const [reportData, setReportData] = useState();

  const sortedCol = useMemo(() => {
    return col
      .map((item) => ({
        ...item,
        orderId: ORDER_ID_MAP[item.id] ?? Number.MAX_SAFE_INTEGER,
      }))
      .sort((a, b) => a.orderId - b.orderId);
  }, [col]);

  const sortedColDownload = useMemo(() => {
    return col
      .map((item) => ({
        ...item,
        orderId: ORDER_ID_MAP_DOWNLOAD[item.id] ?? Number.MAX_SAFE_INTEGER,
      }))
      .sort((a, b) => a.orderId - b.orderId);
  }, [col]);

  const mandatoryCols = useMemo(
    () => col.filter((c) => !ALWAYS_DISABLED.includes(c.id)).map((c) => c.id),
    [col],
  );

  const [rows, setRows] = useState(() => {
    const normed = normaliseRows(data);
    originalDataRef.current = Object.fromEntries(
      normed.map((r) => [r.id, { ...r }]),
    );
    return normed;
  });

  const [isRefining, setIsRefining] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    const normed = normaliseRows(data);
    originalDataRef.current = Object.fromEntries(
      normed.map((r) => [r.id, { ...r }]),
    );
    setRows(normed);
    setIsDirty(false);
    wasSelectedBeforeDeleteRef.current = {};
  }, [data]);
  const [visibleCols, setVisibleCols] = useState(() =>
    col.filter((c) => c.defaultVisible).map((c) => c.id),
  );

  useEffect(() => {
    setVisibleCols(col.filter((c) => c.defaultVisible).map((c) => c.id));
  }, [col]);

  const [fieldEditability] = useState(() =>
    col.reduce((acc, c) => {
      acc[c.id] = !["Scenario_ID", "AC_Text", "AC_ID"].includes(c.id);
      return acc;
    }, {}),
  );

  const { acOptions, acMap } = useMemo(() => {
    const map = {};
    rows.forEach((r) => {
      if (r.AC_ID && r.AC_Text) map[r.AC_ID] = r.AC_Text;
    });
    return { acOptions: Object.keys(map).sort(), acMap: map };
  }, [rows]);

  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [search, setSearch] = useState("");
  const [colSettingsOpen, setColSettingsOpen] = useState(false);
  const [deleteRow, setDeleteRow] = useState(null);
  const [snack, setSnack] = useState({
    open: false,
    msg: "",
    severity: "success",
  });

  // Inline editing state
  const [editingId, setEditingId] = useState(null);
  const [editDraft, setEditDraft] = useState({});

  const showSnack = (msg, severity = "success") =>
    setSnack({ open: true, msg, severity });

  const toggleCol = (colId) =>
    setVisibleCols((prev) =>
      prev.includes(colId) ? prev.filter((c) => c !== colId) : [...prev, colId],
    );

  const displayedCols = sortedCol.filter((c) => visibleCols.includes(c.id));

  const dataColWidthPct = useMemo(() => 100 / VISIBLE_DATA_COL_COUNT, []);

  const tableWidth = useMemo(() => {
    if (displayedCols.length <= VISIBLE_DATA_COL_COUNT) return "100%";
    return `${(displayedCols.length / VISIBLE_DATA_COL_COUNT) * 100}%`;
  }, [displayedCols.length]);

  const filtered = useMemo(() => {
    if (!search.trim()) return rows;
    const q = search.toLowerCase();
    return rows.filter((row) =>
      Object.values(row).some((v) => String(v).toLowerCase().includes(q)),
    );
  }, [rows, search]);

  const paginated = filtered.slice(
    page * rowsPerPage,
    page * rowsPerPage + rowsPerPage,
  );

  const allActiveRows = filtered.filter((r) => !r.is_deleted);
  const allSelected =
    allActiveRows.length > 0 && allActiveRows.every((r) => r.is_selected);
  const someSelected = allActiveRows.some((r) => r.is_selected) && !allSelected;

  const toggleSelectRow = (id) => {
    const updatedRows = rows.map((r) =>
      r.id === id ? { ...r, is_selected: !r.is_selected } : r,
    );
    setRows(updatedRows);
    setIsDirty(computeIsDirty(updatedRows, originalDataRef.current, col));
  };

  const toggleSelectAll = () => {
    const allIds = new Set(allActiveRows.map((r) => r.id));
    const updatedRows = rows.map((r) =>
      allIds.has(r.id) ? { ...r, is_selected: !allSelected } : r,
    );
    setRows(updatedRows);
    setIsDirty(computeIsDirty(updatedRows, originalDataRef.current, col));
  };

  // Start editing a row
  const handleStartEdit = (row) => {
    setEditingId(row.id);
    setEditDraft({ ...row });
  };

  //  Cancel edit
  const handleCancelEdit = (row) => {
    // If it was a new (user-created, never saved) row, remove it
    if (row.is_user_created && !originalDataRef.current[row.id]) {
      const updatedRows = rows.filter((r) => r.id !== row.id);
      setRows(updatedRows);
      setIsDirty(computeIsDirty(updatedRows, originalDataRef.current, col));
      // Restore pre-add column visibility
      if (preAddVisibleColsRef.current !== null) {
        setVisibleCols(preAddVisibleColsRef.current);
        preAddVisibleColsRef.current = null;
      }
    }
    setEditingId(null);
    setEditDraft({});
  };

  //  Draft field change
  const handleDraftChange = (colId, value) => {
    setEditDraft((prev) => ({ ...prev, [colId]: value }));
  };

  // Persist rows to API
  const persistRows = async (
    rowsToSave,
    successMessage = "Changes saved successfully",
    severity = "success",
  ) => {
    setIsSaving(true);
    try {
      await saveTestScenarios({
        s2dStorySrNo,
        emailId,
        rows: rowsToSave,
        agent_id: 2,
        io_direction: "test_idea_output",
      });

      originalDataRef.current = Object.fromEntries(
        rowsToSave.map((r) => [r.id, { ...r }]),
      );
      setIsDirty(false);
      showAlert(successMessage, severity);
      return true;
    } catch (err) {
      setIsDirty(computeIsDirty(rowsToSave, originalDataRef.current, col));
      showAlert("Failed to save changes");
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  // Save inline edit
  const handleSaveInline = async (rowId) => {
    if (isSaving) return;
    const currentRow = rows.find((r) => r.id === rowId);
    // For new rows, validate all mandatory fields are filled
    if (currentRow?.is_user_created && !originalDataRef.current[rowId]) {
      const emptyMandatory = mandatoryCols.filter(
        (colId) => !String(editDraft[colId] ?? "").trim(),
      );
      if (emptyMandatory.length > 0) {
        const labels = emptyMandatory
          .map((colId) => col.find((c) => c.id === colId)?.label || colId)
          .join(", ");
        showAlert(`Please fill in all mandatory fields: ${labels}`);
        return;
      }
    }
    const updatedRows = rows.map((r) => {
      if (r.id !== rowId) return r;
      const updated = { ...editDraft };
      let isEdited = updated.is_edited;
      if (!updated.is_user_created) {
        const original = originalDataRef.current[rowId];
        isEdited = original ? hasDataChanged(original, updated, col) : false;
      }
      return { ...updated, is_edited: isEdited };
    });
    const saved = editDraft;
    const successMessage = saved.is_user_created
      ? "New test scenario added"
      : `Scenario ${saved.Scenario_ID} updated successfully`;
    const ok = await persistRows(updatedRows, successMessage);
    if (ok) {
      setRows(updatedRows);
      setEditingId(null);
      setEditDraft({});
      // Restore pre-add column visibility after a successful new row save
      if (saved.is_user_created && preAddVisibleColsRef.current !== null) {
        setVisibleCols(preAddVisibleColsRef.current);
        preAddVisibleColsRef.current = null;
      }
    } else {
      // Keep edit mode open; don't mark global Save Changes dirty for a failed inline save
      setIsDirty(computeIsDirty(rows, originalDataRef.current, col));
    }
  };

  //  Add new empty row
  const handleOpenAdd = () => {
    if (editingId != null) return;
    const newRow = emptyRow(rows, col, storyId);
    const lastPage = Math.floor(rows.length / rowsPerPage);
    setRows((prev) => [...prev, newRow]);
    setPage(lastPage);
    setEditingId(newRow.id);
    setEditDraft({ ...newRow });
    // Force all mandatory cols visible; snapshot current visibility to restore later
    preAddVisibleColsRef.current = visibleCols;
    setVisibleCols((prev) => [...new Set([...prev, ...mandatoryCols])]);
    setTimeout(() => {
      bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    }, 100);
  };

  const handleDelete = async () => {
    if (!deleteRow || isSaving) return;
    const prevRow = rows.find((r) => r.id === deleteRow.id);
    if (!prevRow) return;

    wasSelectedBeforeDeleteRef.current[deleteRow.id] = !!prevRow.is_selected;
    const scenarioId = deleteRow.Scenario_ID;
    const updatedRows = rows.map((r) =>
      r.id === deleteRow.id
        ? { ...r, is_deleted: true, is_selected: false }
        : r,
    );
    setRows(updatedRows);
    const ok = await persistRows(
      updatedRows,
      `Scenario ${scenarioId} marked as deleted`,
      "warning",
    );
    if (ok) {
      // Advance only on success (close dialog)
      setDeleteRow(null);
      return;
    }

    // Revert on failure so user can retry/cancel without the UI "advancing"
    const revertedRows = rows.map((r) =>
      r.id === deleteRow.id ? { ...prevRow } : r,
    );
    setRows(revertedRows);
    setIsDirty(computeIsDirty(revertedRows, originalDataRef.current, col));
    setDeleteRow({ ...prevRow });
  };

  const handleRestore = async (id) => {
    if (isSaving) return;
    const target = rows.find((r) => r.id === id);
    if (!target) return;

    const wasSelected = wasSelectedBeforeDeleteRef.current[id] ?? false;
    const updatedRows = rows.map((r) =>
      r.id === id ? { ...r, is_deleted: false, is_selected: wasSelected } : r,
    );
    const ok = await persistRows(
      updatedRows,
      `Scenario ${target?.Scenario_ID ?? ""} restored`,
    );

    if (ok) {
      setRows(updatedRows);
      delete wasSelectedBeforeDeleteRef.current[id];
      return;
    }

    setIsDirty(computeIsDirty(rows, originalDataRef.current, col));
  };

  // Save details (persist current rows — e.g. selection changes)
  const handleSaveDetails = async () => {
    if (isSaving) return;
    await persistRows(rows);
  };

  const handleClick = () => {
    updateStatus(3, "pending");
  };

  const [isMaximized, setIsMaximized] = useState(false);

  useEffect(() => {
    if (!isMaximized) return;
    const original = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = original;
    };
  }, [isMaximized]);

  const testIdeasPanel = (
    <Box
      sx={{
        background: "white !important",
        border: `0.0625rem solid ${T.border}`,
        borderRadius: isMaximized ? 0 : "0.625rem",
        p: 2,
        ...(isMaximized && {
          position: "fixed",
          top: 0,
          left: 0,
          width: "100vw",
          height: "100vh",
          zIndex: 1200,
          overflowY: "auto",
          background: T.surface,
        }),
      }}
    >
      <Box
        sx={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          mb: 2,
        }}
      >
        <Box>
          <Typography sx={{ fontWeight: 700, fontSize: "1rem", color: T.text }}>
            Test Ideas
          </Typography>
          <Typography sx={{ fontSize: "0.85rem", color: T.muted, mt: 0.3 }}>
            {filtered.length} scenario{filtered.length !== 1 ? "s" : ""} ·{" "}
            {rows.length} total
            {rows.filter((r) => r.is_selected).length > 0 && (
              <span style={{ color: T.blue, marginLeft: 8, fontWeight: 600 }}>
                · {rows.filter((r) => r.is_selected).length} selected
              </span>
            )}
            {rows.filter((r) => r.is_deleted).length > 0 && (
              <span style={{ color: T.red, marginLeft: 8, fontWeight: 600 }}>
                · {rows.filter((r) => r.is_deleted).length} deleted
              </span>
            )}
          </Typography>
        </Box>

        <Box sx={{ display: "flex", gap: 1, alignItems: "center" }}>
          <Tooltip title="Download Excel">
            <IconButton
              onClick={() =>
                downloadExcel(
                  rows,
                  sortedColDownload,
                  storyId,
                  isDirty,
                  originalDataRef.current,
                )
              }
              sx={{
                border: `0.0625rem solid ${T.border}`,
                borderRadius: "0.5rem",
                width: 36,
                height: 36,
              }}
            >
              <DownloadIcon sx={{ fontSize: "1.35rem" }} />
            </IconButton>
          </Tooltip>
          <TextField
            size="small"
            placeholder="Search scenarios..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(0);
            }}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon sx={{ fontSize: "1.1rem", color: T.muted }} />
                </InputAdornment>
              ),
            }}
            sx={{
              width: 220,
              "& .MuiOutlinedInput-root": {
                borderRadius: "0.5rem",
                fontSize: "0.9125rem",
                height: 36,
              },
              "& .MuiOutlinedInput-root.Mui-focused fieldset": {
                borderColor: "lightgray",
              },
            }}
          />
          <Tooltip title="Manage visible columns">
            <IconButton
              onClick={() => setColSettingsOpen(true)}
              sx={{
                border: `0.0625rem solid ${T.border}`,
                borderRadius: "0.5rem",
                width: 36,
                height: 36,
              }}
            >
              <ViewColumnOutlinedIcon sx={{ fontSize: "1.35rem" }} />
            </IconButton>
          </Tooltip>
          <Button
            variant="contained"
            size="small"
            startIcon={<AddIcon />}
            onClick={handleOpenAdd}
            disabled={!editable || editingId != null}
            sx={{
              fontWeight: 700,
              borderRadius: "0.5rem",
              height: 36,
              backgroundColor: "#2e7d32",
              "&:hover": { backgroundColor: "#2e7d32" },
              "&.Mui-disabled": {
                backgroundColor: "#A5D6A7",
                color: "#fff",
              },
              boxShadow: "none",
              px: 2,
            }}
          >
            Add Row
          </Button>
          <Tooltip title={isMaximized ? "Exit fullscreen" : "Maximize table"}>
            <IconButton
              onClick={() => setIsMaximized((prev) => !prev)}
              sx={{
                border: `0.0625rem solid ${T.border}`,
                borderRadius: "0.5rem",
                width: 36,
                height: 36,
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

      <Paper
        elevation={0}
        sx={{
          border: `0.0625rem solid ${T.border}`,
          borderRadius: "0.625rem",
          overflow: "hidden",
          background: T.surface,
        }}
      >
        <TableContainer
          ref={tableContainerRef}
          sx={{
            overflowX: "auto",
            overflowY: "auto",
            maxHeight: isMaximized ? "calc(100vh - 9.375rem)" : "32.5rem",
          }}
        >
          <Table
            stickyHeader
            size="small"
            sx={{ tableLayout: "fixed", width: tableWidth, minWidth: "100%" }}
          >
            <TableHead>
              <TableRow>
                {(displayedCols || []).length > 0 && (
                  <TableCell
                    padding="checkbox"
                    sx={{
                      backgroundColor: T.bg,
                      borderBottom: `0.0625rem solid ${T.border}`,
                      p: 0,
                      py: 1.5,
                      position: "sticky",
                      left: 0,
                      zIndex: 4,
                      minWidth: 80,
                    }}
                  >
                    <Box
                      sx={{
                        display: "flex",
                        justifyContent: "center",
                        alignItems: "center",
                        width: "100%",
                      }}
                    >
                      <Tooltip
                        title={allSelected ? "Deselect all" : "Select all"}
                      >
                        <Checkbox
                          size="small"
                          checked={allSelected}
                          indeterminate={someSelected}
                          onChange={toggleSelectAll}
                          disabled={!editable}
                          sx={{
                            color: T.muted,
                            "&.Mui-checked": { color: T.blue },
                            "&.MuiCheckbox-indeterminate": { color: T.blue },
                            p: 0.5,
                          }}
                        />
                      </Tooltip>
                    </Box>
                  </TableCell>
                )}

                {displayedCols.map((c) => (
                  <TableCell
                    key={c.id}
                    sx={{
                      backgroundColor: T.bg,
                      borderBottom: `0.0625rem solid ${T.border}`,
                      fontWeight: 700,
                      fontSize: "0.7875rem",
                      color: T.muted,
                      letterSpacing: "0.0375rem",
                      whiteSpace: "nowrap",
                      width: `${dataColWidthPct}%`,
                      minWidth: DATA_COL_MIN_WIDTH,
                      px: 2,
                      py: 1.5,
                    }}
                  >
                    {c.label.toUpperCase()}
                  </TableCell>
                ))}

                {(displayedCols || []).length > 0 && editable && (
                  <TableCell
                    sx={{
                      backgroundColor: T.bg,
                      color: T.muted,
                      borderBottom: `0.0625rem solid ${T.border}`,
                      fontWeight: 700,
                      fontSize: "0.7875rem",
                      letterSpacing: "0.0375rem",
                      whiteSpace: "nowrap",

                      px: 2,
                      py: 1.5,

                      position: "sticky",
                      right: 0,

                      zIndex: 5,

                      minWidth: 90,
                      width: 90,
                      maxWidth: 90,

                      textAlign: "center",
                    }}
                  >
                    ACTIONS
                  </TableCell>
                )}
              </TableRow>
            </TableHead>

            <TableBody>
              {paginated.length === 0 ? (
                <TableRow>
                  <TableCell
                    // colSpan={displayedCols.length + 3}
                    colSpan={displayedCols.length + (editable ? 2 : 1)}
                    sx={{
                      textAlign: "center",
                      py: 5,
                      color: T.muted,
                      fontSize: "0.9125rem",
                    }}
                  >
                    No scenarios found{search ? ` for "${search}"` : ""}
                  </TableCell>
                </TableRow>
              ) : (
                paginated.map((row) => {
                  const isDeleted = row.is_deleted;
                  const isEditing = editingId === row.id;
                  const rowBg = isEditing
                    ? "rgb(253, 248, 255)"
                    : isDeleted
                      ? "#fafafa"
                      : row.is_selected
                        ? "#eff6ff"
                        : T.surface;

                  return (
                    <TableRow
                      key={row.id}
                      sx={{
                        backgroundColor: rowBg,
                        opacity: isDeleted ? 0.55 : 1,
                        transition: "background 0.15s",
                        "&:hover": {
                          backgroundColor: isEditing
                            ? "rgb(253, 248, 255)"
                            : isDeleted
                              ? "#fafafa"
                              : row.is_selected
                                ? "#dbeafe"
                                : "#f3f4f6",
                        },
                      }}
                    >
                      {/* Checkbox cell */}
                      {(displayedCols || []).length > 0 && (
                        <TableCell
                          padding="checkbox"
                          sx={{
                            p: 0,
                            py: isEditing ? 0 : 1.5,
                            borderBottom: `0.0625rem solid ${T.border}`,
                            position: "sticky",
                            left: 0,
                            width: 80,
                            backgroundColor: rowBg,
                            zIndex: 1,
                          }}
                        >
                          <Box
                            sx={{
                              display: "flex",
                              justifyContent: "center",
                              alignItems: "center",
                              width: "100%",
                            }}
                          >
                            {isDeleted ? (
                              <Checkbox
                                size="small"
                                checked={false}
                                disabled
                                icon={
                                  <Box
                                    sx={{
                                      width: 16,
                                      height: 16,
                                      borderRadius: "0.1875rem",
                                      backgroundColor: T.redBg,
                                      border: `0.09375rem solid ${T.red}`,
                                      display: "flex",
                                      alignItems: "center",
                                      justifyContent: "center",
                                    }}
                                  >
                                    <CloseIcon
                                      sx={{
                                        fontSize: "0.7875rem",
                                        color: T.red,
                                      }}
                                    />
                                  </Box>
                                }
                                sx={{ p: 0.5 }}
                              />
                            ) : (
                              <Checkbox
                                size="small"
                                checked={!!row.is_selected}
                                disabled={isEditing || !editable}
                                onChange={() => toggleSelectRow(row.id)}
                                sx={{
                                  color: T.muted,
                                  "&.Mui-checked": { color: T.blue },
                                  p: 0.5,
                                }}
                              />
                            )}
                          </Box>
                        </TableCell>
                      )}

                      {/* Data cells */}
                      {displayedCols.map((c) => {
                        // While editing: show inline input for editable + visible fields,
                        // show non-editable fields as read-only text with their existing value
                        if (isEditing) {
                          return (
                            <TableCell
                              key={c.id}
                              sx={{
                                px: 1,
                                py: 0.5,
                                borderBottom: `0.0625rem solid ${T.border}`,
                                width: `${dataColWidthPct}%`,
                                minWidth: DATA_COL_MIN_WIDTH,
                                maxWidth: 260,
                                verticalAlign: "top",
                              }}
                            >
                              <InlineCell
                                colId={c.id}
                                value={editDraft[c.id]}
                                onChange={handleDraftChange}
                                acMap={acMap}
                                acOptions={acOptions}
                              />
                            </TableCell>
                          );
                        }

                        // Normal read mode
                        return (
                          <TableCell
                            key={c.id}
                            sx={{
                              px: 2,
                              py: 1.5,
                              borderBottom: `0.0625rem solid ${T.border}`,
                              width: `${dataColWidthPct}%`,
                              minWidth: DATA_COL_MIN_WIDTH,
                              maxWidth: 220,
                              verticalAlign: "middle",
                            }}
                          >
                            <CellValue colId={c.id} value={row[c.id]} />
                          </TableCell>
                        );
                      })}

                      {/* Actions cell */}
                      {(displayedCols || []).length > 0 && editable && (
                        <TableCell
                          sx={{
                            px: 1,
                            py: isEditing ? 0.5 : 1.5,
                            borderBottom: `0.0625rem solid ${T.border}`,

                            position: "sticky",
                            right: 0,

                            backgroundColor: rowBg,

                            zIndex: 2,

                            minWidth: 90,
                            width: 90,
                            maxWidth: 90,
                          }}
                        >
                          <Box
                            sx={{
                              display: "flex",
                              gap: 0.5,
                              justifyContent: "center",
                              alignItems: "center",
                            }}
                          >
                            {isEditing ? (
                              <>
                                {/* Save */}
                                <Tooltip title="Save changes">
                                  <span>
                                    <IconButton
                                      size="small"
                                      onClick={() => handleSaveInline(row.id)}
                                      disabled={isSaving}
                                      sx={{
                                        color: T.green,
                                        "&:hover": {
                                          backgroundColor: T.greenBg,
                                        },
                                      }}
                                    >
                                      <CheckIcon sx={{ fontSize: "1.1rem" }} />
                                    </IconButton>
                                  </span>
                                </Tooltip>
                                {/* Cancel */}
                                <Tooltip title="Cancel">
                                  <span>
                                    <IconButton
                                      size="small"
                                      onClick={() => handleCancelEdit(row)}
                                      disabled={isSaving}
                                      sx={{
                                        color: T.muted,
                                        "&:hover": {
                                          backgroundColor: "#f3f4f6",
                                        },
                                      }}
                                    >
                                      <CloseIcon sx={{ fontSize: "1.1rem" }} />
                                    </IconButton>
                                  </span>
                                </Tooltip>
                              </>
                            ) : !isDeleted ? (
                              <>
                                <Tooltip title="Edit row">
                                  <span>
                                    <IconButton
                                      size="small"
                                      onClick={() => handleStartEdit(row)}
                                      disabled={isSaving}
                                      sx={{
                                        color: T.amber,
                                        "&:hover": {
                                          backgroundColor: T.amberBg,
                                        },
                                      }}
                                    >
                                      <EditOutlinedIcon
                                        sx={{ fontSize: "1.1rem" }}
                                      />
                                    </IconButton>
                                  </span>
                                </Tooltip>
                                <Tooltip title="Mark as deleted">
                                  <span>
                                    <IconButton
                                      size="small"
                                      onClick={() => setDeleteRow(row)}
                                      disabled={isSaving}
                                      sx={{
                                        color: T.red,
                                        "&:hover": { backgroundColor: T.redBg },
                                      }}
                                    >
                                      <DeleteOutlineIcon
                                        sx={{ fontSize: "1.1rem" }}
                                      />
                                    </IconButton>
                                  </span>
                                </Tooltip>
                              </>
                            ) : (
                              <Tooltip title="Undo delete">
                                <span>
                                  <IconButton
                                    size="small"
                                    onClick={() => handleRestore(row.id)}
                                    disabled={isSaving}
                                    sx={{
                                      color: T.green,
                                      "&:hover": { backgroundColor: T.greenBg },
                                    }}
                                  >
                                    <UndoIcon sx={{ fontSize: "1.35rem" }} />
                                  </IconButton>
                                </span>
                              </Tooltip>
                            )}
                          </Box>
                        </TableCell>
                      )}
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </TableContainer>
        <TablePagination
          component="div"
          count={filtered.length}
          page={page}
          onPageChange={(_, p) => setPage(p)}
          rowsPerPage={rowsPerPage}
          onRowsPerPageChange={(e) => {
            setRowsPerPage(parseInt(e.target.value, 10));
            setPage(0);
          }}
          rowsPerPageOptions={[5, 10, 25, 50]}
          sx={{
            borderTop: `0.0625rem solid ${T.border}`,
            fontSize: "0.85rem",
            "& .MuiTablePagination-selectLabel, & .MuiTablePagination-displayedRows":
              { fontSize: "0.85rem", color: T.muted },
            "& .MuiSelect-select": { fontSize: "0.85rem" },
          }}
        />
      </Paper>
    </Box>
  );

  return (
    <Box
      sx={{
        background: T.bg,
        p: 2,
        pb: 0,
        fontFamily: FONT,
        // overflow: "hidden"
        "& *": { fontFamily: `${FONT} !important` },
      }}
    >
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
              <Typography sx={{ fontWeight: 700, fontSize: "1rem", mb: 1 }}>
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
                    eval_id={eval_id}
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
                        data: insight_id,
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

      {isMaximized
        ? ReactDOM.createPortal(testIdeasPanel, document.body)
        : testIdeasPanel}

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
          variant="outlined"
          onClick={handleSaveDetails}
          disabled={!isDirty || isSaving}
          sx={{
            borderRadius: "0.5rem",
            px: 3,
            py: 1,
            // fontSize: "0.9125rem",
            // fontWeight: 700,
            textTransform: "none",
            borderColor: isDirty ? PURPLE : BORDER,
            color: isDirty ? PURPLE : MUTED,
            "&:hover": {
              borderColor: "#6b2bda",
              bgcolor: LIGHT_PURPLE,
            },
            "&.Mui-disabled": {
              borderColor: BORDER,
              color: MUTED,
            },
            transition: "all 0.2s",
          }}
        >
          <Box display="flex" alignItems="center" gap={1}>
            <SaveOutlinedIcon sx={{ fontSize: "1.225rem" }} />
            {isSaving ? "Saving…" : "Save Changes"}
          </Box>
        </Button>
        <Button
          variant="text"
          onClick={handleClick}
          disabled={isRefining || isDirty}
          startIcon={
            isRefining ? (
              <HourglassTopIcon sx={{ fontSize: "1.225rem" }} />
            ) : (
              <PlayArrowOutlinedIcon sx={{ fontSize: "1.225rem" }} />
            )
          }
          sx={{
            pr: 2,
            backgroundColor: isRefining || isDirty ? "#d1d5db" : "success.main",
            color: isRefining || isDirty ? "#6b7280" : "white",
            "&:hover": {
              backgroundColor: isRefining || isDirty ? "#d1d5db" : "#3ea363",
            },
          }}
        >
          {isRefining
            ? "Continuing To Test Cases..."
            : "Continue To Test Cases"}
        </Button>
      </Box>

      <ColumnSettingsDialog
        open={colSettingsOpen}
        onClose={() => setColSettingsOpen(false)}
        visibleCols={visibleCols}
        onToggle={toggleCol}
        col={sortedCol}
      />

      <DeleteDialog
        open={!!deleteRow}
        onClose={() => !isSaving && setDeleteRow(null)}
        onConfirm={handleDelete}
        row={deleteRow}
        isSaving={isSaving}
      />

      <Snackbar
        open={snack.open}
        autoHideDuration={3000}
        onClose={() => setSnack((s) => ({ ...s, open: false }))}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
      >
        <Alert
          severity={snack.severity}
          onClose={() => setSnack((s) => ({ ...s, open: false }))}
          sx={{
            borderRadius: "0.625rem",
            fontFamily: FONT,
            fontSize: "0.9125rem",
          }}
        >
          {snack.msg}
        </Alert>
      </Snackbar>
      <div ref={bottomRef} />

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
            boxShadow: "0 1.25rem 3.75rem rgba(0,0,0,0.25)",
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

export default TestIdeasResponse;
