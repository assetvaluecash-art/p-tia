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
  Divider,
  Select,
  MenuItem,
  FormControl,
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
import UploadOutlinedIcon from "@mui/icons-material/UploadOutlined";
import HourglassTopIcon from "@mui/icons-material/HourglassTop";
import SummarizeOutlinedIcon from "@mui/icons-material/SummarizeOutlined";
import DownloadIcon from "@mui/icons-material/Download";
import CheckIcon from "@mui/icons-material/Check";
import SaveOutlinedIcon from "@mui/icons-material/SaveOutlined";
import XLSX from "xlsx-js-style";
import { useSelector } from "react-redux";
import RagEvalScoreRow from "../../../Chat AI/RagEvalScoreRow";
import { showAlert } from "../../../../common/AlertMessage";
import AnswerInsightsModal from "../../../Chat AI V2/AnswerInsightsModal";
import { fulfillTestData, getKBFabricInsights, pushToJira, saveTestScenarios } from "../s2dService";
import CircularProgress from "@mui/material/CircularProgress";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import ConfidenceTrigger from "../Evaluation Report/ConfidenceTrigger";
import EvaluationReport from "../Evaluation Report/EvaluationReport";
import UndoIcon from "@mui/icons-material/Undo";
import { DataGrid } from "@mui/x-data-grid";
import "../../../Customers/Customers.css";
import "../../CLI/CliAgent.css";

const EVAL_FLAG = import.meta.env.VITE_SHOW_EVAL_S2D?.trim() === "true";

const PURPLE = "#7c3aed";
const LIGHT_PURPLE = "#F5F3FF";
const BORDER = "#e2e8f0";
const MUTED = "#94a3b8";

//column order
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

const EDITABLE_COLUMNS = new Set([
  "description",
  "preconditions",
  "test_steps",
  "expected_outcome",
  "test_data_guidelines",
  "module",
  "function",
  "sub_function",
  "flow_type",
  "test_type",
  "test_principles",
  "execution_layer",
  "execution_priority",
]);

const MANDATORY_COLUMNS = new Set([
  "test_case_id",
  "description",
  "preconditions",
  "test_steps",
  "expected_outcome",
  "test_data_guidelines",
  "scenario_origin",
]);

const MULTILINE_FIELDS = [
  "purpose",
  "description",
  "scenario_intent",
  "key_business_rules",
  "preconditions",
  "test_steps",
  "expected_outcome",
  "test_data_guidelines",
];

const getColMinWidth = (colId) =>
  MULTILINE_FIELDS.includes(colId) ? 240 : 150;

const VISIBLE_DATA_COL_COUNT = 5;

const RISK_COLUMNS = ["tier1_risk_band", "tier2_risk_band", "fused_risk_band"];
const CHIP_COLUMNS = [
  "flow_type",
  "test_type",
  "scenario_origin",
  "execution_layer",
  "reuse_decision",
];
const BADGE_COLUMNS = ["execution_priority"];

const getRiskColor = (risk) => {
  if (!risk) return {};
  const r = String(risk).toLowerCase();
  if (r === "critical" || r === "c")
    return { color: T.red, bg: T.redBg, border: T.red };
  if (r === "high" || r === "h")
    return { color: T.amber, bg: T.amberBg, border: T.amber };
  if (r === "medium" || r === "m")
    return { color: T.amber, bg: T.amberBg, border: T.amber };
  if (r === "low" || r === "l")
    return { color: T.green, bg: T.greenBg, border: T.green };
  return { color: T.muted, bg: "#f3f4f6", border: T.border };
};

const getFusedRiskColor = (risk) => {
  if (!risk) return {};
  const r = String(risk).toLowerCase();
  if (r === "critical" || r === "c" || r === "high" || r === "h")
    return { color: T.red, bg: T.redBg, border: T.red };

  if (r === "medium" || r === "m")
    return { color: T.amber, bg: T.amberBg, border: T.amber };
  if (r === "low" || r === "l")
    return { color: T.blue, bg: T.blueBg, border: T.blue };
  return { color: T.muted, bg: "#f3f4f6", border: T.border };
};

const getPriorityColor = (p) => {
  if (!p) return {};
  const v = String(p).toUpperCase();
  if (v === "P1") return { color: T.red, bg: T.redBg, border: T.red };
  if (v === "P2") return { color: T.amber, bg: T.amberBg, border: T.amber };
  if (v === "P3") return { color: T.blue, bg: T.blueBg, border: T.blue };
  if (v === "P4") return { color: T.green, bg: T.greenBg, border: T.green };
  return { color: T.muted, bg: "#f3f4f6", border: T.border };
};

const normaliseRows = (rawRows) =>
  rawRows.map((r, idx) => ({
    ...r,
    id: r.id ?? r.test_case_id ?? idx,
    is_deleted: r.is_deleted ?? false,
    is_edited: r.is_edited ?? false,
    is_user_created: r.is_user_created ?? false,
    is_selected: r.is_selected ?? false,
    linked_test_ids: Array.isArray(r.linked_test_ids)
      ? r.linked_test_ids.join(", ")
      : (r.linked_test_ids ?? ""),
    test_steps: Array.isArray(r.test_steps)
      ? r.test_steps.map((s, i) => `${i + 1}. ${s}`).join("\n")
      : (r.test_steps ?? ""),
  }));

const hasDataChanged = (original, updated, cols) =>
  cols.some(
    (c) => String(original[c.id] ?? "") !== String(updated[c.id] ?? ""),
  );

const computeIsDirty = (currentRows, original, cols) => {
  const originalIds = Object.keys(original);
  if (currentRows.length !== originalIds.length) return true;
  return currentRows.some((r) => {
    const orig = original[r.id];
    if (!orig) return true;
    if (orig.is_deleted !== r.is_deleted) return true;
    if (orig.is_selected !== r.is_selected) return true;
    return hasDataChanged(orig, r, cols);
  });
};

/** User-created test_case_id: TC-<STORY-ID>-USER-CREATED-001 */
const getNextTestCaseId = (rows, storyId) => {
  const story = String(storyId || "").trim().toUpperCase();
  const prefix = `TC-${story}-USER-CREATED-`;
  const escapedStory = story.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(
    `^TC-${escapedStory}-USER-CREATED-(\\d+)$`,
    "i",
  );

  let maxNum = 0;
  for (const r of rows || []) {
    const id = String(r.test_case_id ?? "").trim();
    const m = id.match(pattern);
    if (m) maxNum = Math.max(maxNum, parseInt(m[1], 10));
  }

  return `${prefix}${String(maxNum + 1).padStart(3, "0")}`;
};

const emptyRow = (rows, cols, storyId) => {
  const blank = cols.reduce((acc, c) => ({ ...acc, [c.id]: "" }), {});
  blank.id = Date.now();
  blank.test_case_id = getNextTestCaseId(rows, storyId);
  blank.scenario_origin = "USER_CREATED";
  blank.is_deleted = false;
  blank.is_edited = false;
  blank.is_user_created = true;
  blank.is_selected = false;
  return blank;
};

// Column color-group + width mapping, matched exactly to the reference

const COLOR_GROUPS = {
  blue: { header: "4472C4", body: "DDEBF7" },
  green: { header: "548235", body: "C6EFCE" },
  orange: { header: "ED7D31", body: "FCE4D6" },
  none: { header: null, body: null },
};

const COLUMN_GROUP_MAP = {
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

const COLUMN_WIDTH_MAP = {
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

const getGroupColors = (colId) =>
  COLOR_GROUPS[COLUMN_GROUP_MAP[colId] || "blue"];

const HEADER_BORDER = {
  top: { style: "thin", color: { rgb: "000000" } },
  bottom: { style: "thin", color: { rgb: "000000" } },
  left: { style: "thin", color: { rgb: "000000" } },
  right: { style: "thin", color: { rgb: "000000" } },
};

const styleHeaderCell = (worksheet, ref, label, headerColor) => {
  if (!worksheet[ref]) worksheet[ref] = { t: "s", v: label ?? "" };
  worksheet[ref].s = {
    font: { bold: true, name: "Calibri", sz: 11, color: { rgb: "000000" } },
    ...(headerColor
      ? { fill: { patternType: "solid", fgColor: { rgb: headerColor } } }
      : {}),
    alignment: { horizontal: "center", vertical: "top" },
    border: HEADER_BORDER,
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

const applySheetStyling = (
  worksheet,
  numRows,
  numCols,
  groupForCol,
  colLabels,
) => {
  const fullRange = {
    s: { r: 0, c: 0 },
    e: { r: numRows - 1, c: numCols - 1 },
  };
  worksheet["!ref"] = XLSX.utils.encode_range(fullRange);

  for (let C = 0; C < numCols; C++) {
    const { header, body } = groupForCol(C);
    const headerRef = XLSX.utils.encode_cell({ r: 0, c: C });
    styleHeaderCell(worksheet, headerRef, colLabels[C], header);

    for (let R = 1; R < numRows; R++) {
      const bodyRef = XLSX.utils.encode_cell({ r: R, c: C });
      styleBodyCell(worksheet, bodyRef, body);
    }
  }
};

const getRowsForDownload = (rows, isDirty, originalData = {}) =>
  rows.filter((r) => {
    if (!isDirty) return !!r.is_selected && !r.is_deleted;
    const orig = originalData[r.id];
    if (!orig) return false;
    return !!orig.is_selected && !orig.is_deleted;
  });

const downloadExcel = (
  rows,
  col,
  executionPlanner,
  reuseTraceability,
  storyId = "",
) => {
  // Caller already filters to BE-consistent selection; use rows as-is
  const downloadRows = rows;

  if (!downloadRows || downloadRows.length === 0) {
    showAlert("No Data Found For Test Cases");
    return;
  }

  const EXCLUDED_FIELDS = new Set([
    "is_deleted",
    "is_edited",
    "is_user_created",
    "is_selected",
  ]);

  const visibleCols = col.filter((c) => !EXCLUDED_FIELDS.has(c.id));

  // Execution Planner sheet (uniform blue group, like the reference)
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
  const plannerSheet = XLSX.utils.json_to_sheet(plannerRows, {
    header: plannerLabels,
  });
  applySheetStyling(
    plannerSheet,
    plannerRows.length + 1,
    plannerLabels.length,
    () => COLOR_GROUPS.blue,
    plannerLabels,
  );
  plannerSheet["!cols"] = [{ wch: 28 }, { wch: 21 }, { wch: 19 }];

  // Test Cases sheet (multi-color-group, per reference workbook)
  const tcLabels = visibleCols.map((c) => c.label);
  const tcSheet = XLSX.utils.json_to_sheet(
    downloadRows.map((row) => {
      const obj = {};
      visibleCols.forEach((c) => {
        obj[c.label] = row[c.id] ?? "";
      });
      return obj;
    }),
    { header: tcLabels },
  );
  applySheetStyling(
    tcSheet,
    downloadRows.length + 1,
    visibleCols.length,
    (colIndex) => getGroupColors(visibleCols[colIndex].id),
    tcLabels,
  );
  tcSheet["!cols"] = visibleCols.map((c) => ({
    wch: COLUMN_WIDTH_MAP[c.id] ?? 20,
  }));

  // Reuse Traceability sheet (uniform blue group, like the reference)
  const reuseLabels = ["test_case_id", "reuse_decision", "linked_test_ids"];
  const reuseRows = (reuseTraceability || []).map((r) => ({
    test_case_id: r.scenario_id ?? "",
    reuse_decision: r.reuse_decision ?? "",
    linked_test_ids: (r.linked_test_ids || []).join(", "),
  }));
  const reuseSheet = XLSX.utils.json_to_sheet(reuseRows, {
    header: reuseLabels,
  });
  applySheetStyling(
    reuseSheet,
    reuseRows.length + 1,
    reuseLabels.length,
    () => COLOR_GROUPS.blue,
    reuseLabels,
  );
  reuseSheet["!cols"] = [{ wch: 25 }, { wch: 14 }, { wch: 23 }];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, plannerSheet, "Execution Planner");
  XLSX.utils.book_append_sheet(workbook, tcSheet, "Test Cases");
  XLSX.utils.book_append_sheet(workbook, reuseSheet, "Reuse Traceability");
  const now = new Date();
  const ts = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}_${String(now.getHours()).padStart(2, "0")}${String(now.getMinutes()).padStart(2, "0")}${String(now.getSeconds()).padStart(2, "0")}`;
  XLSX.writeFile(workbook, `${String(storyId).toUpperCase()}_Test_Cases_${ts}.xlsx`);
};

const Card = ({ children, style }) => (
  <MuiCard
    sx={{
      p: 2,
      borderRadius: "0.625rem",
      background: T.surface,
      border: `0.0625rem solid ${T.border}`,
      boxShadow: "0 0.0625rem 0.125rem rgba(0,0,0,0.05)",
      ...style,
    }}
  >
    {children}
  </MuiCard>
);

const GetTestDataLink = ({ onClick }) => (
  <span
    role="button"
    tabIndex={0}
    onClick={(e) => {
      e.stopPropagation();
      onClick?.();
    }}
    onKeyDown={(e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        e.stopPropagation();
        onClick?.();
      }
    }}
    style={{
      fontSize: "0.9125rem",
      color: T.blue,
      textDecoration: "underline",
      cursor: "pointer",
      fontFamily: FONT,
      fontWeight: 600,
      whiteSpace: "nowrap",
    }}
  >
    Get Test Data
  </span>
);

const CellValue = ({ colId, value, onGetTestData }) => {
  if (colId === "test_data") {
    return <GetTestDataLink onClick={() => onGetTestData?.()} />;
  }

  if (value === null || value === undefined || value === "")
    return <span style={{ color: T.muted, fontSize: "0.85rem" }}>—</span>;

  if (RISK_COLUMNS.includes(colId)) {
    const c =
      colId === "fused_risk_band"
        ? getFusedRiskColor(String(value))
        : getRiskColor(String(value));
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
          whiteSpace: "nowrap",
        }}
      >
        {value}
      </Box>
    );
  }

  if (BADGE_COLUMNS.includes(colId)) {
    const c = getPriorityColor(String(value));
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
          whiteSpace: "nowrap",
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

  if (colId === "test_steps") {
    const lines = String(value).split("\n").filter(Boolean);
    return (
      <span style={{ fontSize: "0.9125rem", color: T.text, lineHeight: 1.5 }}>
        {lines.map((line, i) => (
          <span key={i} style={{ display: "block" }}>
            {line}
          </span>
        ))}
      </span>
    );
  }

  if (colId === "test_case_id") {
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

const DROPDOWN_OPTIONS = {
  flow_type: ["Happy", "Exception", "Alternate"],
  test_type: ["Positive", "Negative", "Boundary", "Regulatory", "Data"],
  test_principles: ["STT", "BVA", "Impact Analysis"],
  execution_layer: ["CIT", "SIT", "UAT", "MULTI"],
  execution_priority: ["P1", "P2", "P3"],
};

const InlineCell = ({ colId, value, onChange, isNewRow }) => {
  const isEditable = EDITABLE_COLUMNS.has(colId);
  const isMandatory = MANDATORY_COLUMNS.has(colId);
  const dropdownOptions = DROPDOWN_OPTIONS[colId];

  if (colId === "test_data") {
    return (
      <span
        style={{
          fontSize: "0.85rem",
          color: T.blue,
          textDecoration: "underline",
          fontFamily: FONT,
          fontWeight: 600,
        }}
      >
        Get Test Data
      </span>
    );
  }

  if (!isEditable) {
    return (
      <span style={{ fontSize: "0.85rem", color: T.muted, fontFamily: FONT }}>
        {value || value === 0 ? String(value) : "—"}
      </span>
    );
  }

  if (dropdownOptions) {
    return (
      <FormControl
        fullWidth
        size="small"
        sx={{
          "& .MuiOutlinedInput-root": {
            fontSize: "0.85rem",
            fontFamily: FONT,
            borderRadius: "0.375rem",
            backgroundColor: T.surface,
            "& fieldset": {
              borderColor: isNewRow && isMandatory ? T.amber : T.border2,
            },
            "&:hover fieldset": { borderColor: T.blue },
            "&.Mui-focused fieldset": {
              borderColor: T.blue,
              borderWidth: "0.09375rem",
            },
          },
        }}
      >
        <Select
          value={value || ""}
          onChange={(e) => onChange(colId, e.target.value)}
          displayEmpty
          renderValue={(selected) =>
            selected ? (
              <span style={{ fontSize: "0.85rem", fontFamily: FONT }}>
                {selected}
              </span>
            ) : (
              <span
                style={{
                  fontSize: "0.85rem",
                  fontFamily: FONT,
                  color: T.muted,
                }}
              >
                {isNewRow && isMandatory ? "Required" : "Select…"}
              </span>
            )
          }
        >
          {dropdownOptions.map((opt) => (
            <MenuItem
              key={opt}
              value={opt}
              sx={{ fontSize: "0.85rem", fontFamily: FONT }}
            >
              {opt}
            </MenuItem>
          ))}
        </Select>
      </FormControl>
    );
  }

  return (
    <TextField
      value={value || ""}
      onChange={(e) => onChange(colId, e.target.value)}
      size="small"
      multiline={MULTILINE_FIELDS.includes(colId)}
      minRows={MULTILINE_FIELDS.includes(colId) ? 2 : undefined}
      fullWidth
      placeholder={isNewRow && isMandatory ? `Required` : undefined}
      sx={{
        width: "100%",
        "& .MuiOutlinedInput-root": {
          fontSize: "0.85rem",
          fontFamily: FONT,
          borderRadius: "0.375rem",
          backgroundColor: T.surface,
          "& fieldset": {
            borderColor: isNewRow && isMandatory ? T.amber : T.border2,
          },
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

const ColumnSettingsDialog = ({
  open,
  onClose,
  visibleCols,
  onToggle,
  cols,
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
            if (visibleCols.length === cols.length) {
              cols.forEach((c) => {
                if (visibleCols.includes(c.id)) {
                  onToggle(c.id);
                }
              });
            } else {
              cols.forEach((c) => {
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
          {visibleCols.length === cols.length ? "Deselect All" : "Select All"}
        </Button>
      </Box>

      <FormGroup>
        {cols.map((c) => (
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

const TestDataDetailsDialog = ({
  open,
  onClose,
  loading,
  heading,
  intent,
  rows,
  columns,
}) => (
  <Dialog
    open={open}
    onClose={loading ? undefined : onClose}
    maxWidth="md"
    fullWidth
    PaperProps={{
      sx: {
        borderRadius: "0.75rem",
        fontFamily: FONT,
        maxHeight: "85vh",
      },
    }}
  >
    <DialogTitle
      sx={{
        fontFamily: FONT,
        fontWeight: 700,
        fontSize: "1.05rem",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        borderBottom: `0.0625rem solid ${T.border}`,
        py: 1.5,
        px: 2.5,
      }}
    >
      <Box>
        <Typography
          component="span"
          sx={{
            fontFamily: FONT,
            fontWeight: 700,
            fontSize: "1.05rem",
            color: T.text,
          }}
        >
          {heading || "Test Data"}
        </Typography>
        {intent ? (
          <Typography
            sx={{
              fontFamily: FONT,
              fontSize: "0.8rem",
              color: T.muted,
              mt: 0.25,
            }}
          >
            {intent}
          </Typography>
        ) : null}
      </Box>
      <IconButton
        size="small"
        onClick={onClose}
        disabled={loading}
        aria-label="Close"
      >
        <CloseIcon fontSize="small" />
      </IconButton>
    </DialogTitle>
    <DialogContent sx={{ px: 2.5, py: 2, "&.MuiDialogContent-root": { pt: 2 } }}>
      {loading ? (
        <Box
          sx={{
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            minHeight: 200,
          }}
        >
          <CircularProgress size={36} sx={{ color: T.accent }} />
        </Box>
      ) : (
        <div className="cliagent-root customers-page" style={{ padding: 0 }}>
          <DataGrid
            className="customers-grid"
            rows={rows}
            columns={columns}
            getRowId={(row) => row.id}
            disableRowSelectionOnClick
            autoHeight
            pageSizeOptions={[5, 10, 25]}
            initialState={{
              pagination: { paginationModel: { pageSize: 5, page: 0 } },
            }}
            localeText={{
              noRowsLabel: `No ${heading || "test data"} records found`,
              paginationRowsPerPage: "Rows",
            }}
            slotProps={{
              pagination: {
                labelRowsPerPage: "Rows",
                labelDisplayedRows: ({ from, to, count }) =>
                  count === 0 ? "0 records" : `${from}–${to} of ${count}`,
              },
            }}
          />
        </div>
      )}
    </DialogContent>
    <DialogActions
      sx={{ px: 2.5, py: 1.5, borderTop: `0.0625rem solid ${T.border}` }}
    >
      <Button
        onClick={onClose}
        disabled={loading}
        sx={{
          textTransform: "none",
          fontFamily: FONT,
          borderRadius: "0.5rem",
          color: T.text,
        }}
      >
        Close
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
          {row?.test_case_id} — {row?.scenario_title}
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

const TestCaseResponse = ({
  data = [],
  colsProp,
  evalData = {},
  summary = [],
  updateStatus,
  onSave,
  editable = true,
  insight_id,
  storyId = "",
  s2dStorySrNo = "",
  emailId = "",
  eval_id,
  is_push_to_platform = false,
}) => {
  const [expanded, setExpanded] = useState(false);
  const DEFAULT_VISIBLE_COUNT = 2;
  const hasMore =
    Array.isArray(summary) && summary.length > DEFAULT_VISIBLE_COUNT;
  const visibleSummary =
    Array.isArray(summary) && !expanded
      ? summary.slice(0, DEFAULT_VISIBLE_COUNT)
      : summary;
  const cols = useMemo(() => {
    const base = colsProp ? colsProp : [];
    return base
      .map((item) => ({
        ...item,
        orderId: ORDER_ID_MAP[item.id] ?? Number.MAX_SAFE_INTEGER,
      }))
      .sort((a, b) => a.orderId - b.orderId);
  }, [colsProp]);

  const rawTestCases = Array.isArray(data)
    ? data
    : (data?.generated_test_cases ?? []);
  const executionPlanner = Array.isArray(data)
    ? {}
    : (data?.execution_planner ?? {});
  const reuseTraceability = Array.isArray(data)
    ? []
    : (data?.reuse_traceability ?? []);
  const originalDataRef = useRef({});
  const bottomRef = useRef(null);
  const wasSelectedBeforeDeleteRef = useRef({});

  const [insightModal, setInsightModal] = useState({
    open: false,
    data: null,
  });
  const [isInsightLoading, setIsInsightLoading] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportData, setReportData] = useState();
  const [testDataModal, setTestDataModal] = useState({
    open: false,
    loading: false,
    heading: "",
    intent: "",
    rows: [],
    columns: [],
  });

  const [rows, setRows] = useState(() => {
    const normed = normaliseRows(rawTestCases);
    originalDataRef.current = Object.fromEntries(
      normed.map((r) => [r.id, { ...r }]),
    );
    return normed;
  });

  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isPushing, setIsPushing] = useState(false);
  const [hasPushedSuccessfully, setHasPushedSuccessfully] = useState(false);
  const selectedPlatformName = useSelector(
    (state) => state.s2d.selectedPlatformName,
  );
  const capitalizedPlatformName = selectedPlatformName
    ? selectedPlatformName.charAt(0).toUpperCase() +
      selectedPlatformName.slice(1)
    : "";
  const normalizedDisplayPlatform = (selectedPlatformName || "")
    .toLowerCase()
    .replace(/[\s-]/g, "_");
  const canPushToPlatform =
    normalizedDisplayPlatform === "azuredevops" ||
    normalizedDisplayPlatform === "azure_devops";
  const displayPlatformName = canPushToPlatform
    ? "Azure Devops"
    : capitalizedPlatformName;
  const isPushAlreadyDone =
    Boolean(is_push_to_platform) || hasPushedSuccessfully;
  const isPushDisabled =
    isPushing || !canPushToPlatform || isPushAlreadyDone;

  useEffect(() => {
    setHasPushedSuccessfully(false);
  }, [is_push_to_platform, storyId, s2dStorySrNo]);

  useEffect(() => {
    const normed = normaliseRows(rawTestCases);
    originalDataRef.current = Object.fromEntries(
      normed.map((r) => [r.id, { ...r }]),
    );
    setRows(normed);
    setIsDirty(false);
    wasSelectedBeforeDeleteRef.current = {};
  }, [data]);

  const [visibleCols, setVisibleCols] = useState(() =>
    cols.filter((c) => c.defaultVisible).map((c) => c.id),
  );

  useEffect(() => {
    setVisibleCols(cols.filter((c) => c.defaultVisible).map((c) => c.id));
  }, [cols]);

  const [isMaximized, setIsMaximized] = useState(false);

  useEffect(() => {
    if (!isMaximized) return;
    const original = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = original;
    };
  }, [isMaximized]);

  const displayedCols = cols.filter((c) => visibleCols.includes(c.id));

  const dataColWidthPct = useMemo(() => 100 / VISIBLE_DATA_COL_COUNT, []);

  const extraMandatoryCols = useMemo(() => {
    const visibleIds = new Set(displayedCols.map((c) => c.id));
    return cols.filter(
      (c) => MANDATORY_COLUMNS.has(c.id) && !visibleIds.has(c.id),
    );
  }, [displayedCols, cols]);

  const extraEditableCols = useMemo(() => {
    const visibleIds = new Set(displayedCols.map((c) => c.id));
    return cols.filter(
      (c) => EDITABLE_COLUMNS.has(c.id) && !visibleIds.has(c.id),
    );
  }, [displayedCols, cols]);

  const toggleCol = (colId) =>
    setVisibleCols((prev) =>
      prev.includes(colId) ? prev.filter((c) => c !== colId) : [...prev, colId],
    );

  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [search, setSearch] = useState("");
  const [colSettingsOpen, setColSettingsOpen] = useState(false);
  const [deleteRow, setDeleteRow] = useState(null);

  const [editingId, setEditingId] = useState(null);
  const [editDraft, setEditDraft] = useState({});

  const [mandatoryErrors, setMandatoryErrors] = useState(new Set());

  const showSnack = (msg, severity = "success") => {
    showAlert(msg, severity);
  };

  const closeTestDataModal = () => {
    setTestDataModal({
      open: false,
      loading: false,
      heading: "",
      intent: "",
      rows: [],
      columns: [],
    });
  };

  const handleGetTestData = async (row) => {
    const intentValue = String(row?.test_data_guidelines ?? "").trim();
    if (!intentValue) {
      showSnack("No test data guidelines available for this row", "error");
      return;
    }

    setTestDataModal({
      open: true,
      loading: true,
      heading: "",
      intent: intentValue,
      rows: [],
      columns: [],
    });

    try {
      const response = await fulfillTestData(intentValue);
      const results = response?.results && typeof response.results === "object"
        ? response.results
        : {};

      // Heading = results key (e.g. EquityHolding); columns = object keys; rows = values
      const resultKey =
        Object.keys(results).find((key) => Array.isArray(results[key])) || "";
      const resultRows = resultKey ? results[resultKey] : [];

      const columnKeys =
        resultRows.length > 0 && resultRows[0] && typeof resultRows[0] === "object"
          ? Object.keys(resultRows[0])
          : [];

      const columns = columnKeys.map((field) => ({
        field,
        headerName: field,
        flex: 1,
        minWidth: 140,
        valueFormatter: (value) =>
          value == null || value === "" ? "—" : String(value),
      }));

      const modalRows = resultRows.map((item, index) => ({
        id: index,
        ...item,
      }));

      setTestDataModal({
        open: true,
        loading: false,
        heading: resultKey,
        intent: intentValue,
        rows: modalRows,
        columns,
      });
    } catch (error) {
      console.error("Failed to fetch test data details:", error);
      showSnack(error?.message || "Failed to load test data details", "error");
      closeTestDataModal();
    }
  };

  const isEditingNewRow = Boolean(
    editingId &&
    rows.find((r) => r.id === editingId)?.is_user_created &&
    !originalDataRef.current[editingId],
  );

  const activeColCount = isEditingNewRow
    ? displayedCols.length + extraMandatoryCols.length
    : displayedCols.length;

  const tableMinWidth = useMemo(() => {
    if (activeColCount <= VISIBLE_DATA_COL_COUNT) return "100%";
    const ratio = activeColCount / VISIBLE_DATA_COL_COUNT;
    return `${ratio * 100}%`;
  }, [activeColCount]);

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
    setIsDirty(computeIsDirty(updatedRows, originalDataRef.current, cols));
  };

  const toggleSelectAll = () => {
    const allIds = new Set(allActiveRows.map((r) => r.id));
    const updatedRows = rows.map((r) =>
      allIds.has(r.id) ? { ...r, is_selected: !allSelected } : r,
    );
    setRows(updatedRows);
    setIsDirty(computeIsDirty(updatedRows, originalDataRef.current, cols));
  };

  const handleStartEdit = (row) => {
    setEditingId(row.id);
    setEditDraft({ ...row });
    setMandatoryErrors(new Set());
  };

  const handleCancelEdit = (row) => {
    if (row.is_user_created && !originalDataRef.current[row.id]) {
      const updatedRows = rows.filter((r) => r.id !== row.id);
      setRows(updatedRows);
      setIsDirty(computeIsDirty(updatedRows, originalDataRef.current, cols));
    }
    setEditingId(null);
    setEditDraft({});
    setMandatoryErrors(new Set());
  };

  const handleDraftChange = (colId, value) => {
    setEditDraft((prev) => ({ ...prev, [colId]: value }));

    if (mandatoryErrors.has(colId)) {
      setMandatoryErrors((prev) => {
        const next = new Set(prev);
        next.delete(colId);
        return next;
      });
    }
  };

  const extractApiMessage = (payload) => {
    if (typeof payload === "string" && payload.trim()) return payload;
    if (payload && typeof payload === "object") {
      if (typeof payload.message === "string" && payload.message.trim()) {
        return payload.message;
      }
      if (typeof payload.detail === "string" && payload.detail.trim()) {
        return payload.detail;
      }
    }
    return null;
  };

  const handlePushToPlatform = async () => {
    if (!selectedPlatformName || isPushing || !canPushToPlatform || isPushAlreadyDone)
      return;
    setIsPushing(true);
    try {
      const data = await pushToJira({
        storyId,
        s2dStorySrNo,
        itemType: "story",
        platformName: selectedPlatformName,
        emailId,
      });
      setHasPushedSuccessfully(true);
      const message = extractApiMessage(data);
      showAlert(
        message || `push to ${displayPlatformName} successfull`,
        "success",
      );
    } catch (err) {
      const message = extractApiMessage(err?.response?.data);
      showAlert(message || `failed to push to ${displayPlatformName}`);
    } finally {
      setIsPushing(false);
    }
  };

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
        agent_id: 3,
        io_direction: "test_case_output",
      });
      if (onSave) {
        await onSave(rowsToSave);
      }
      originalDataRef.current = Object.fromEntries(
        rowsToSave.map((r) => [r.id, { ...r }]),
      );
      setIsDirty(false);
      showAlert(successMessage, severity);
      return true;
    } catch (err) {
      setIsDirty(computeIsDirty(rowsToSave, originalDataRef.current, cols));
      showAlert("Failed to save changes");
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveInline = async (rowId) => {
    if (isSaving) return;
    const editingRow = rows.find((r) => r.id === rowId);
    const isNewRow =
      editingRow?.is_user_created && !originalDataRef.current[rowId];

    if (isNewRow) {
      const errors = new Set();
      MANDATORY_COLUMNS.forEach((colId) => {
        const val = String(editDraft[colId] ?? "").trim();
        if (!val) errors.add(colId);
      });
      if (errors.size > 0) {
        setMandatoryErrors(errors);
        showAlert(
          `Please fill all required fields: ${[...errors]
            .map((id) => cols.find((c) => c.id === id)?.label ?? id)
            .join(", ")}`,
        );
        return;
      }
    }

    let draftToSave = { ...editDraft };
    if (draftToSave.test_steps) {
      const lines = String(draftToSave.test_steps)
        .split("\n")
        .map((l) => l.replace(/^\d+\.\s*/, "").trim())
        .filter(Boolean);
      draftToSave.test_steps = lines.map((l, i) => `${i + 1}. ${l}`).join("\n");
    }

    const updatedRows = rows.map((r) => {
      if (r.id !== rowId) return r;
      const updated = { ...draftToSave };
      let isEdited = updated.is_edited;
      if (!updated.is_user_created) {
        const original = originalDataRef.current[rowId];
        isEdited = original ? hasDataChanged(original, updated, cols) : false;
      }
      return { ...updated, is_edited: isEdited };
    });
    const saved = draftToSave;
    const successMessage = saved.is_user_created
      ? "New test case added"
      : `Test case ${saved.test_case_id} updated successfully`;
    const ok = await persistRows(updatedRows, successMessage);
    if (ok) {
      setRows(updatedRows);
      setEditingId(null);
      setEditDraft({});
      setMandatoryErrors(new Set());
    } else {
      setIsDirty(computeIsDirty(rows, originalDataRef.current, cols));
    }
  };

  const handleOpenAdd = () => {
    if (editingId != null) return;
    const newRow = emptyRow(rows, cols, storyId);
    const lastPage = Math.floor(rows.length / rowsPerPage);
    setRows((prev) => [...prev, newRow]);
    setPage(lastPage);
    setEditingId(newRow.id);
    setEditDraft({ ...newRow });
    setMandatoryErrors(new Set());
    setTimeout(() => {
      bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    }, 100);
  };

  const handleDelete = async () => {
    if (!deleteRow || isSaving) return;
    const prevRow = rows.find((r) => r.id === deleteRow.id);
    if (!prevRow) return;

    wasSelectedBeforeDeleteRef.current[deleteRow.id] = !!prevRow.is_selected;
    const testCaseId = deleteRow.test_case_id;
    const updatedRows = rows.map((r) =>
      r.id === deleteRow.id
        ? { ...r, is_deleted: true, is_selected: false }
        : r,
    );
    setRows(updatedRows);
    const ok = await persistRows(
      updatedRows,
      `Test case ${testCaseId} marked as deleted`,
      "warning",
    );
    if (ok) {
      setDeleteRow(null);
      return;
    }

    const revertedRows = rows.map((r) =>
      r.id === deleteRow.id ? { ...prevRow } : r,
    );
    setRows(revertedRows);
    setIsDirty(computeIsDirty(revertedRows, originalDataRef.current, cols));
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
      `Test case ${target?.test_case_id ?? ""} restored`,
    );

    if (ok) {
      setRows(updatedRows);
      delete wasSelectedBeforeDeleteRef.current[id];
      return;
    }

    setIsDirty(computeIsDirty(rows, originalDataRef.current, cols));
  };

  const handleSaveChanges = async () => {
    if (isSaving) return;
    await persistRows(rows);
  };

  const selectedCount = rows.filter((r) => r.is_selected).length;
  const deletedCount = rows.filter((r) => r.is_deleted).length;

  const getEditingCols = (rowId) => {
    const editingRow = rows.find((r) => r.id === rowId);
    const isNewRow =
      editingRow?.is_user_created && !originalDataRef.current[rowId];
    if (!isNewRow) return displayedCols;
    return [...displayedCols, ...extraMandatoryCols];
  };

  const testCasesPanel = (
    <Box
      sx={{
        background: "white",
        border: `0.0625rem solid ${T.border}`,
        borderRadius: isMaximized ? 0 : "0.625rem",
        p: 2,
        width: "100%",
        maxWidth: "100%",
        boxSizing: "border-box",
        minWidth: 0,
        contain: "layout",
        overflow: "hidden",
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
          flexWrap: "wrap",
          gap: 1,
          mb: 2,
          minWidth: 0,
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography sx={{ fontWeight: 700, fontSize: "1rem", color: T.text }}>
            Test Cases
          </Typography>
          <Typography sx={{ fontSize: "0.85rem", color: T.muted, mt: 0.3 }}>
            {filtered.length} test case{filtered.length !== 1 ? "s" : ""} ·{" "}
            {rows.length} total
            {selectedCount > 0 && (
              <span style={{ color: T.blue, marginLeft: 8, fontWeight: 600 }}>
                · {selectedCount} selected
              </span>
            )}
            {deletedCount > 0 && (
              <span style={{ color: T.red, marginLeft: 8, fontWeight: 600 }}>
                · {deletedCount} deleted
              </span>
            )}
          </Typography>
        </Box>

        <Box
          sx={{
            display: "flex",
            gap: 1,
            alignItems: "center",
            flexWrap: "wrap",
            minWidth: 0,
          }}
        >
          {/* <Tooltip title="Download Excel">
            <IconButton
              onClick={() => {
                const liveExecutionPlanner = {
                  "Overall Volume Summary": {
                    "Total Test Cases": rows.length,
                    "AC Seeded Count": rows.filter(
                      (r) =>
                        String(
                          r.scenario_origin ?? r.Origin ?? "",
                        ).toUpperCase() === "AC_SEEDED",
                    ).length,
                    "Impact Enriched Count": rows.filter(
                      (r) =>
                        String(
                          r.scenario_origin ?? r.Origin ?? "",
                        ).toUpperCase() === "IMPACT_ENRICHED",
                    ).length,
                  },
                  "Execution Layer Distribution": {
                    CIT: rows.filter(
                      (r) =>
                        String(r.execution_layer ?? "").toUpperCase() === "CIT",
                    ).length,
                    SIT: rows.filter(
                      (r) =>
                        String(r.execution_layer ?? "").toUpperCase() === "SIT",
                    ).length,
                    UAT: rows.filter(
                      (r) =>
                        String(r.execution_layer ?? "").toUpperCase() === "UAT",
                    ).length,
                    MULTI: rows.filter(
                      (r) =>
                        String(r.execution_layer ?? "").toUpperCase() ===
                        "MULTI",
                    ).length,
                  },
                  "Priority Distribution": {
                    P1: rows.filter(
                      (r) =>
                        String(r.execution_priority ?? "").toUpperCase() ===
                        "P1",
                    ).length,
                    P2: rows.filter(
                      (r) =>
                        String(r.execution_priority ?? "").toUpperCase() ===
                        "P2",
                    ).length,
                    P3: rows.filter(
                      (r) =>
                        String(r.execution_priority ?? "").toUpperCase() ===
                        "P3",
                    ).length,
                  },
                };

                const liveReuseTraceability = rows.map((r) => ({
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

                downloadExcel(
                  rows,
                  cols,
                  liveExecutionPlanner,
                  liveReuseTraceability,
                );
              }}
              sx={{
                border: `0.0625rem solid ${T.border}`,
                borderRadius: "0.5rem",
                width: 36,
                height: 36,
                flexShrink: 0,
              }}
            >
              <DownloadIcon sx={{ fontSize: "1.35rem" }} />
            </IconButton>
          </Tooltip> */}
          <Tooltip title="Download Excel">
            <IconButton
              onClick={() => {
                const downloadRows = getRowsForDownload(
                  rows,
                  isDirty,
                  originalDataRef.current,
                );

                if (downloadRows.length === 0) {
                  showAlert("No Data Found For Test Cases");
                  return;
                }

                // Dynamically bucket by whatever origin values exist in the data
                const originCounts = downloadRows.reduce((acc, r) => {
                  const rawOrigin = String(
                    r.scenario_origin ?? r.Origin ?? "",
                  ).trim();
                  if (!rawOrigin) return acc; // skip rows with no origin set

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

                const liveExecutionPlanner = {
                  "Overall Volume Summary": {
                    "Total Test Cases": downloadRows.length,
                    ...originCounts,
                  },
                  "Execution Layer Distribution": {
                    CIT: downloadRows.filter(
                      (r) =>
                        String(r.execution_layer ?? "").toUpperCase() === "CIT",
                    ).length,
                    SIT: downloadRows.filter(
                      (r) =>
                        String(r.execution_layer ?? "").toUpperCase() === "SIT",
                    ).length,
                    UAT: downloadRows.filter(
                      (r) =>
                        String(r.execution_layer ?? "").toUpperCase() === "UAT",
                    ).length,
                    MULTI: downloadRows.filter(
                      (r) =>
                        String(r.execution_layer ?? "").toUpperCase() ===
                        "MULTI",
                    ).length,
                  },
                  "Priority Distribution": {
                    P1: downloadRows.filter(
                      (r) =>
                        String(r.execution_priority ?? "").toUpperCase() ===
                        "P1",
                    ).length,
                    P2: downloadRows.filter(
                      (r) =>
                        String(r.execution_priority ?? "").toUpperCase() ===
                        "P2",
                    ).length,
                    P3: downloadRows.filter(
                      (r) =>
                        String(r.execution_priority ?? "").toUpperCase() ===
                        "P3",
                    ).length,
                  },
                };

                const liveReuseTraceability = downloadRows.map((r) => ({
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

                downloadExcel(
                  downloadRows,
                  cols,
                  liveExecutionPlanner,
                  liveReuseTraceability,
                  storyId,
                );
              }}
              sx={{
                border: `0.0625rem solid ${T.border}`,
                borderRadius: "0.5rem",
                width: 36,
                height: 36,
                flexShrink: 0,
              }}
            >
              <DownloadIcon sx={{ fontSize: "1.35rem" }} />
            </IconButton>
          </Tooltip>
          <TextField
            size="small"
            placeholder="Search test cases..."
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
              width: { xs: "100%", sm: 230 },
              maxWidth: 230,
              flexShrink: 1,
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
                flexShrink: 0,
              }}
            >
              <ViewColumnOutlinedIcon sx={{ fontSize: "1.35rem" }} />
            </IconButton>
          </Tooltip>

          <Button
            disabled={!editable || editingId != null}
            variant="contained"
            size="small"
            startIcon={<AddIcon />}
            onClick={handleOpenAdd}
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
              flexShrink: 0,
              whiteSpace: "nowrap",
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
                flexShrink: 0,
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
          width: "100%",
          maxWidth: "100%",
          minWidth: 0,
          contain: "layout",
        }}
      >
        <TableContainer
          sx={{
            overflowX: "auto",
            overflowY: "auto",
            maxHeight: isMaximized ? "calc(100vh - 9.375rem)" : "32.5rem",
            width: "100%",
            maxWidth: "100%",
            minWidth: 0,
            position: "relative",
          }}
        >
          <Table
            stickyHeader
            size="small"
            sx={{
              tableLayout: "fixed",
              width: tableMinWidth,
              minWidth: "100%",
            }}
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
                          disabled={!editable}
                          size="small"
                          checked={allSelected}
                          indeterminate={someSelected}
                          onChange={toggleSelectAll}
                          sx={{
                            color: T.muted,
                            "&.Mui-checked": { color: T.blue },
                            "&.MuiCheckbox-indeterminate": { color: T.blue },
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
                      minWidth: getColMinWidth(c.id),
                      width: `${dataColWidthPct}%`,
                      px: 2,
                      py: 1.5,
                    }}
                  >
                    {c.label.toUpperCase()}
                  </TableCell>
                ))}

                {isEditingNewRow &&
                  extraMandatoryCols.map((c) => (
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
                        minWidth: getColMinWidth(c.id),
                        width: `${dataColWidthPct}%`,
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
                    colSpan={displayedCols.length + (editable ? 2 : 1)}
                    sx={{
                      textAlign: "center",
                      py: 5,
                      color: T.muted,
                      fontSize: "0.9125rem",
                    }}
                  >
                    No test cases found{search ? ` for "${search}"` : ""}
                  </TableCell>
                </TableRow>
              ) : (
                paginated.map((row) => {
                  const isDeleted = row.is_deleted;
                  const isEditing = editingId === row.id;
                  const isNewRow =
                    isEditing &&
                    row.is_user_created &&
                    !originalDataRef.current[row.id];

                  const rowEditingCols = isEditing
                    ? getEditingCols(row.id)
                    : displayedCols;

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
                              height: "100%",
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

                      {rowEditingCols.map((c) => {
                        const isMandatoryExtra =
                          isNewRow && !visibleCols.includes(c.id);
                        const hasError = isNewRow && mandatoryErrors.has(c.id);

                        if (isEditing) {
                          return (
                            <TableCell
                              key={c.id}
                              sx={{
                                px: 1,
                                py: 0.5,
                                borderBottom: `0.0625rem solid ${T.border}`,
                                wordBreak: "break-word",
                                overflowWrap: "break-word",
                                minWidth: getColMinWidth(c.id),
                                width: `${dataColWidthPct}%`,
                                verticalAlign: "top",
                                ...(hasError && {
                                  backgroundColor: T.redBg,
                                  borderLeft: `0.125rem solid ${T.red}`,
                                }),
                              }}
                            >
                              <InlineCell
                                colId={c.id}
                                value={editDraft[c.id]}
                                onChange={handleDraftChange}
                                isNewRow={isNewRow}
                              />
                            </TableCell>
                          );
                        }

                        return (
                          <TableCell
                            key={c.id}
                            sx={{
                              px: 2,
                              py: 1.5,
                              borderBottom: `0.0625rem solid ${T.border}`,
                              wordBreak: "break-word",
                              overflowWrap: "break-word",
                              minWidth: getColMinWidth(c.id),
                              width: `${dataColWidthPct}%`,
                              verticalAlign: "middle",
                            }}
                          >
                            <CellValue
                              colId={c.id}
                              value={row[c.id]}
                              onGetTestData={() => handleGetTestData(row)}
                            />
                          </TableCell>
                        );
                      })}

                      {!isEditing &&
                        isEditingNewRow &&
                        extraMandatoryCols.map((c) => (
                          <TableCell
                            key={`filler-${c.id}`}
                            sx={{
                              px: 2,
                              py: 1.5,
                              borderBottom: `0.0625rem solid ${T.border}`,
                              minWidth: getColMinWidth(c.id),
                              width: `${dataColWidthPct}%`,
                            }}
                          />
                        ))}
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
                            textAlign: "center",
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
              {
                fontSize: "0.85rem",
                color: T.muted,
              },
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
        width: "100%",
        maxWidth: "100%",
        minWidth: 0,
        boxSizing: "border-box",
        "& *": { fontFamily: `${FONT} !important` },
      }}
    >
      {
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
      }

      {isMaximized
        ? ReactDOM.createPortal(testCasesPanel, document.body)
        : testCasesPanel}

      <Box
        sx={{
          position: "sticky",
          bottom: -1,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          gap: 1,
          mt: 2,
          pt: 1,
          pb: 1,
          background: T.bg,
          zIndex: 10,
          borderTop: `0.0625rem solid ${T.border}`,
        }}
      >
        <Box>
          {selectedPlatformName ? (
            <Box
              sx={{
                display: "inline-flex",
                flexDirection: "column",
                alignItems: "flex-start",
              }}
            >
              <Button
                variant="text"
                onClick={handlePushToPlatform}
                disabled={isPushDisabled}
                startIcon={
                  <UploadOutlinedIcon sx={{ fontSize: "1.225rem" }} />
                }
                sx={{
                  borderRadius: "0.5rem",
                  px: 3,
                  py: 1,
                  minHeight: 40,
                  height: 40,
                  textTransform: "none",
                  backgroundColor: isPushDisabled ? "#d1d5db" : PURPLE,
                  color: isPushDisabled ? "#6b7280" : "white",
                  "&:hover": {
                    backgroundColor: isPushDisabled ? "#d1d5db" : "#6b2bda",
                  },
                  "&.Mui-disabled": {
                    backgroundColor: "#d1d5db",
                    color: "#6b7280",
                  },
                }}
              >
                {isPushing
                  ? "Pushing…"
                  : `Push to ${displayPlatformName}`}
              </Button>
              {!canPushToPlatform ? (
                <Typography
                  sx={{
                    mt: 0.5,
                    fontSize: "0.75rem",
                    color: T.muted,
                    textAlign: "center",
                    whiteSpace: "nowrap",
                    width: 0,
                    minWidth: "100%",
                  }}
                >
                  *Coming Soon For {displayPlatformName}
                </Typography>
              ) : null}
            </Box>
          ) : null}
        </Box>
        <Box sx={{ display: "flex", gap: 1, alignItems: "center" }}>
          <Button
            variant="outlined"
            onClick={handleSaveChanges}
            disabled={!isDirty || isSaving}
            sx={{
              borderRadius: "0.5rem",
              px: 3,
              py: 1,
              minHeight: 40,
              height: 40,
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
            onClick={() => updateStatus(4, "pending")}
            disabled={isDirty}
            startIcon={<PlayArrowOutlinedIcon sx={{ fontSize: "1.225rem" }} />}
            sx={{
              borderRadius: "0.5rem",
              px: 3,
              py: 1,
              minHeight: 40,
              height: 40,
              textTransform: "none",
              backgroundColor: isDirty ? "#d1d5db" : "success.main",
              color: isDirty ? "#6b7280" : "white",
              "&:hover": {
                backgroundColor: isDirty ? "#d1d5db" : "#3ea363",
              },
            }}
          >
            Proceed To BDD Generation
          </Button>
        </Box>
      </Box>

      <ColumnSettingsDialog
        open={colSettingsOpen}
        onClose={() => setColSettingsOpen(false)}
        visibleCols={visibleCols}
        onToggle={toggleCol}
        cols={cols}
      />

      <DeleteDialog
        open={!!deleteRow}
        onClose={() => !isSaving && setDeleteRow(null)}
        onConfirm={handleDelete}
        row={deleteRow}
        isSaving={isSaving}
      />

      <TestDataDetailsDialog
        open={testDataModal.open}
        onClose={closeTestDataModal}
        loading={testDataModal.loading}
        heading={testDataModal.heading}
        intent={testDataModal.intent}
        rows={testDataModal.rows}
        columns={testDataModal.columns}
      />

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

export default TestCaseResponse;
