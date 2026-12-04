import React, { useState, useEffect, useRef } from "react";
import {
  Card,
  CardContent,
  Typography,
  Box,
  Button,
  Checkbox,
  IconButton,
  TextField,
  Tooltip,
  Collapse,
  Chip,
  Divider,
  Select,
  MenuItem,
  Modal,
} from "@mui/material";
import AddCircleOutlineIcon from "@mui/icons-material/AddCircleOutline";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import CheckIcon from "@mui/icons-material/Check";
import CloseIcon from "@mui/icons-material/Close";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import ExpandLessIcon from "@mui/icons-material/ExpandLess";
import CheckBoxOutlineBlankIcon from "@mui/icons-material/CheckBoxOutlineBlank";
import CheckBoxIcon from "@mui/icons-material/CheckBox";
import DisabledByDefaultOutlinedIcon from "@mui/icons-material/DisabledByDefaultOutlined";
import AccountTreeOutlinedIcon from "@mui/icons-material/AccountTreeOutlined";
import PlayArrowOutlinedIcon from "@mui/icons-material/PlayArrowOutlined";
import SaveOutlinedIcon from "@mui/icons-material/SaveOutlined";
import UndoIcon from "@mui/icons-material/Undo";
import { showAlert } from "../../../../common/AlertMessage";
import { saveTestScenarios } from "../s2dService";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import InfoModalIcon from "./InfoModalIcon";

// ─── Constants ───────────────────────────────────────────────────────────────
const CATEGORY_OPTIONS = [
  "Performance",
  "Security",
  "Availability",
  "Compatibility",
  "Accessibility",
  "Others",
];
const PURPLE = "#7c3aed";
const LIGHT_PURPLE = "#F5F3FF";
const BORDER = "#e2e8f0";
const MUTED = "#94a3b8";
const STATUS_OPTIONS = ["INFERRED", "EXPLICIT", "UNKNOWN"];
const REVIEW_STATUS_OPTIONS = [
  "MARKED_FOR_REVIEW",
  "APPROVED",
  "PENDING",
  "REJECTED",
];
const BLANK_NFR = {
  id: "",
  category: "",
  description: "",
  status: "USER ADDED",
  review_status: "REVIEWED",
  rationale: "",
  disabled: false,
};
const B_LABEL_CHAR_LIMIT = 55;
const FONT_FAMILY = "'DM Sans', system-ui, sans-serif";

// ─── Style Helpers ────────────────────────────────────────────────────────────
const statusStyle = (s) =>
  ({
    INFERRED: {
      color: "#d97706",
      bgcolor: "#fff7ed",
      border: "0.0625rem solid #d97706",
    },
    EXPLICIT: {
      color: "#16a34a",
      bgcolor: "#f0fdf4",
      border: "0.0625rem solid #16a34a",
    },
  })[s] || {
    color: "#64748b",
    bgcolor: "#f3f4f6",
    border: "0.0625rem solid #cbd5e1",
  };

const reviewStyle = (rs) =>
  ({
    MARKED_FOR_REVIEW: {
      color: "#d97706",
      bgcolor: "#fff7ed",
      border: "0.0625rem solid #d97706",
    },
    APPROVED: {
      color: "#16a34a",
      bgcolor: "#f0fdf4",
      border: "0.0625rem solid #16a34a",
    },
    REJECTED: {
      color: "#dc2626",
      bgcolor: "#fef2f2",
      border: "0.0625rem solid #dc2626",
    },
  })[rs] || {
    color: "#64748b",
    bgcolor: "#f3f4f6",
    border: "0.0625rem solid #cbd5e1",
  };

const typeColor = (type) =>
  ({
    Function: { color: "#7c3aed", bgcolor: "#F5F3FF" },
    ProductLine: { color: "#0369a1", bgcolor: "#e0f2fe" },
    Process: { color: "#0f766e", bgcolor: "#ccfbf1" },
    SubFunction: { color: "#9333ea", bgcolor: "#faf5ff" },
    Requirement: { color: "#b45309", bgcolor: "#fef3c7" },
    UserStory: { color: "#be185d", bgcolor: "#fce7f3" },
  })[type] || { color: "#64748b", bgcolor: "#f1f5f9" };

// ─── Pure Helpers ─────────────────────────────────────────────────────────────
const extractType = (str) => str.match(/^\(([^)]+)\)/)?.[1] ?? null;
const extractLabel = (str) => str.replace(/^\([^)]+\)\s*/, "");

// ─── Shared sx presets ────────────────────────────────────────────────────────
const purpleIconBtn = { color: PURPLE, "&:hover": { bgcolor: LIGHT_PURPLE } };
const mutedIconBtn = { color: MUTED, "&:hover": { bgcolor: "#f1f5f9" } };
const redIconBtn = { color: "#ef4444", "&:hover": { bgcolor: "#fee2e2" } };
const greenIconBtn = { color: "#22c55e", "&:hover": { bgcolor: "#dcfce7" } };
const purpleTextBtn = {
  fontSize: "0.85rem",
  fontWeight: 600,
  color: PURPLE,
  textTransform: "none",
  "&:hover": { bgcolor: LIGHT_PURPLE },
  px: 1.5,
  borderRadius: "0.375rem",
};
const inputSx = (extra = {}) => ({
  "& .MuiOutlinedInput-root": {
    fontSize: "0.85rem",
    borderRadius: "0.375rem",
    "&.Mui-focused fieldset": { borderColor: PURPLE },
    ...extra,
  },
});
const countChip = (label) => (
  <Chip
    label={label}
    size="small"
    sx={{
      height: 22,
      fontSize: "0.7875rem",
      fontWeight: 600,
      bgcolor: LIGHT_PURPLE,
      color: PURPLE,
      borderRadius: "0.375rem",
    }}
  />
);

// ─── Reusable: Save/Cancel & Edit/Delete icon pairs ──────────────────────────
const SaveCancelIcons = ({ onSave, onCancel, disabled }) => (
  <>
    <Tooltip title="Save">
      <span>
        <IconButton
          size="small"
          onClick={onSave}
          disabled={disabled}
          sx={greenIconBtn}
        >
          <CheckIcon sx={{ fontSize: "1.35rem" }} />
        </IconButton>
      </span>
    </Tooltip>
    <Tooltip title="Cancel">
      <IconButton size="small" onClick={onCancel} sx={mutedIconBtn}>
        <CloseIcon sx={{ fontSize: "1.35rem" }} />
      </IconButton>
    </Tooltip>
  </>
);

const EditDeleteIcons = ({ onEdit, onDelete }) => (
  <>
    <Tooltip title="Edit">
      <IconButton size="small" onClick={onEdit} sx={purpleIconBtn}>
        <EditOutlinedIcon sx={{ fontSize: "1.35rem" }} />
      </IconButton>
    </Tooltip>
    <Tooltip title="Delete (soft)">
      <IconButton size="small" onClick={onDelete} sx={redIconBtn}>
        <DeleteOutlineIcon sx={{ fontSize: "1.35rem" }} />
      </IconButton>
    </Tooltip>
  </>
);

const UndoDeleteIcon = ({ onUndo }) => (
  <Tooltip title="Undo delete">
    <IconButton size="small" onClick={onUndo} sx={purpleIconBtn}>
      <UndoIcon sx={{ fontSize: "1.35rem" }} />
    </IconButton>
  </Tooltip>
);

// ─── Reusable: tri-state checkbox ────────────────────────────────────────────
const TriCheckbox = ({
  checked,
  disabled,
  indeterminate,
  onChange,
  tooltip,
}) => (
  <Tooltip title={tooltip}>
    <Checkbox
      checked={checked}
      disabled={disabled}
      indeterminate={indeterminate}
      onChange={onChange}
      size="small"
      icon={<CheckBoxOutlineBlankIcon sx={{ fontSize: "1.35rem" }} />}
      checkedIcon={<CheckBoxIcon sx={{ fontSize: "1.35rem", color: PURPLE }} />}
      indeterminateIcon={
        <DisabledByDefaultOutlinedIcon
          sx={{ fontSize: "1.35rem", color: "#ef4444" }}
        />
      }
      sx={{ p: 0.5 }}
    />
  </Tooltip>
);

// ─── Reusable: collapsed summary bar ─────────────────────────────────────────
const CollapsedBar = ({ label, onClick }) => (
  <Box
    onClick={onClick}
    sx={{
      p: 1.5,
      borderRadius: "0.5rem",
      border: `0.09375rem solid ${BORDER}`,
      bgcolor: "#f8fafc",
      display: "flex",
      alignItems: "center",
      cursor: "pointer",
      "&:hover": { borderColor: PURPLE },
    }}
  >
    <Typography fontSize="0.9125rem" color="text.secondary">
      {label} —{" "}
      <span style={{ color: PURPLE, fontWeight: 600 }}>click to expand</span>
    </Typography>
  </Box>
);

// ─── Reusable: expand/collapse toggle icon ───────────────────────────────────
const ExpandToggle = ({ expanded, onToggle }) => (
  <Tooltip title={expanded ? "Collapse" : "Expand"}>
    <IconButton size="small" onClick={onToggle} sx={purpleIconBtn}>
      {expanded ? (
        <ExpandLessIcon sx={{ fontSize: "1.35rem" }} />
      ) : (
        <ExpandMoreIcon sx={{ fontSize: "1.35rem" }} />
      )}
    </IconButton>
  </Tooltip>
);

// ─── Reusable: section toolbar (Select All + right slot) ─────────────────────
const SectionToolbar = ({
  allSelected,
  onToggleAll,
  right,
  isAllSelectRequired = true,
}) => (
  <Box display="flex" alignItems="center" gap={1} mb={0.5}>
    {isAllSelectRequired && (
      <Button size="small" onClick={onToggleAll} sx={purpleTextBtn}>
        {allSelected ? "Deselect All" : "Select All"}
      </Button>
    )}

    {right}
  </Box>
);
// ─── Section Header ───────────────────────────────────────────────────────────
const SectionHeader = ({ title, subtitle, badges, controls }) => (
  <Box
    display="flex"
    alignItems="flex-start"
    justifyContent="space-between"
    mb={1}
  >
    <Box>
      <Typography variant="h6" fontWeight={700} fontSize="1rem">
        {title}
      </Typography>
      {subtitle && (
        <Typography
          variant="body2"
          color="text.secondary"
          mt={0.3}
          fontSize="0.85rem"
        >
          {subtitle}
        </Typography>
      )}
    </Box>
    <Box display="flex" alignItems="center" gap={1}>
      {badges}
      {controls}
    </Box>
  </Box>
);

// ─── ID Chip ──────────────────────────────────────────────────────────────────
const IDChip = ({ id, disabled, selected }) => (
  <Chip
    label={id}
    size="small"
    sx={{
      height: 20,
      fontSize: "0.7875rem",
      fontWeight: 700,
      borderRadius: "0.25rem",
      bgcolor: disabled ? "#e2e8f0" : selected ? PURPLE : "#ede9fe",
      color: disabled ? MUTED : selected ? "#fff" : PURPLE,
    }}
  />
);

// ─── NEW badge chip (shown when is_user_created === true from BE) ──────────────────────
const NewBadge = () => (
  <Chip
    label="New"
    size="small"
    sx={{
      height: 18,
      fontSize: "0.725rem",
      fontWeight: 700,
      bgcolor: "#dbeafe",
      color: "#1d4ed8",
      borderRadius: "0.25rem",
    }}
  />
);

// ─── AC Row ───────────────────────────────────────────────────────────────────
const ACRow = ({
  ac,
  selected,
  disabled,
  onToggle,
  onEdit,
  onDelete,
  onUndo,
}) => {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(ac.text);

  const handleSave = () => {
    if (draft.trim()) onEdit(ac.id, draft.trim());
    setEditing(false);
  };
  const handleCancel = () => {
    setDraft(ac.text);
    setEditing(false);
  };

  return (
    <Box
      sx={{
        p: 1.5,
        px: 2,
        borderRadius: "0.5rem",
        border: "0.09375rem solid",
        mb: 1,
        transition: "all 0.2s",
        borderColor: disabled ? BORDER : selected ? PURPLE : BORDER,
        bgcolor: disabled
          ? "#fafafa"
          : selected
            ? LIGHT_PURPLE
            : "background.paper",
        opacity: disabled ? 0.55 : 1,
      }}
    >
      <Box display="flex" alignItems="flex-start" gap={1}>
        <TriCheckbox
          checked={!disabled && selected}
          disabled={disabled}
          indeterminate={disabled}
          onChange={() => !disabled && onToggle(ac.id)}
          tooltip={disabled ? "Deleted" : selected ? "Deselect" : "Select"}
        />
        <Box flex={1} minWidth={0}>
          <Box display="flex" alignItems="center" gap={1} mb={0.5}>
            <IDChip id={ac.id} disabled={disabled} selected={selected} />
            {/* BE-driven is_deleted badge */}
            {disabled && (
              <Chip
                label="Deleted"
                size="small"
                sx={{
                  height: 18,
                  fontSize: "0.725rem",
                  bgcolor: "#fee2e2",
                  color: "#ef4444",
                  borderRadius: "0.25rem",
                }}
              />
            )}
            {/* BE-driven is_user_created badge */}
            {!disabled && ac.is_user_created && <NewBadge />}
          </Box>
          {editing ? (
            <TextField
              multiline
              fullWidth
              size="small"
              value={draft}
              autoFocus
              onChange={(e) => setDraft(e.target.value)}
              sx={{ mt: 0.5, ...inputSx({ fontSize: "0.9125rem" }) }}
            />
          ) : (
            <Typography
              fontSize="0.9125rem"
              color={disabled ? "text.disabled" : "text.primary"}
              lineHeight={1.6}
              sx={{ wordBreak: "break-word" }}
            >
              {ac.text}
            </Typography>
          )}
        </Box>
        {!disabled ? (
          <Box display="flex" gap={0.5} ml={1} flexShrink={0}>
            {editing ? (
              <SaveCancelIcons onSave={handleSave} onCancel={handleCancel} />
            ) : (
              <EditDeleteIcons
                onEdit={() => setEditing(true)}
                onDelete={() => onDelete(ac.id)}
              />
            )}
          </Box>
        ) : (
          <Box display="flex" gap={0.5} ml={1} flexShrink={0}>
            <UndoDeleteIcon onUndo={() => onUndo(ac.id)} />
          </Box>
        )}
      </Box>
    </Box>
  );
};

// ─── NFR Table Helpers ────────────────────────────────────────────────────────
const TH = ({ children, width, textAlign = "left" }) => (
  <th
    style={{
      textAlign,
      padding: "0.5625rem 0.75rem",
      fontSize: "0.7875rem",
      fontWeight: 700,
      color: "black",
      letterSpacing: "0.03125rem",
      borderBottom: `0.09375rem solid ${BORDER}`,
      whiteSpace: "nowrap",
      width: width || "auto",
      fontFamily: FONT_FAMILY,
      background: "#f8fafc",
    }}
  >
    {children}
  </th>
);

const EditableCell = ({
  value,
  editing,
  onChange,
  multiline = false,
  placeholder = "",
}) =>
  editing ? (
    <TextField
      size="small"
      fullWidth
      multiline={multiline}
      minRows={multiline ? 2 : 1}
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      sx={inputSx()}
    />
  ) : (
    <Typography fontSize="0.85rem" lineHeight={1.6} sx={{ wordBreak: "break-word" }}>
      {value || <span style={{ color: MUTED, fontStyle: "italic" }}>—</span>}
    </Typography>
  );

const EditableSelect = ({ value, editing, onChange, options, styleMap }) => {
  const style = styleMap(value);
  return editing ? (
    <Select
      size="small"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      sx={{
        fontSize: "0.85rem",
        minWidth: 160,
        borderRadius: "0.375rem",
        "& .MuiOutlinedInput-notchedOutline": { borderColor: BORDER },
        "&.Mui-focused .MuiOutlinedInput-notchedOutline": {
          borderColor: PURPLE,
        },
      }}
    >
      {options.map((o) => (
        <MenuItem key={o} value={o} sx={{ fontSize: "0.85rem" }}>
          {o}
        </MenuItem>
      ))}
    </Select>
  ) : (
    <Box
      sx={{
        display: "inline-flex",
        px: 1,
        py: 0.3,
        borderRadius: "0.375rem",
        fontSize: "0.7875rem",
        fontWeight: 600,
        whiteSpace: "nowrap",
        ...style,
      }}
    >
      {value || "—"}
    </Box>
  );
};

// ─── NFR Row ──────────────────────────────────────────────────────────────────
const NFRRow = ({
  nfr,
  selected,
  onToggle,
  onEdit,
  onDelete,
  onUndo,
  isNew = false,
  onSaveNew,
  onCancelNew,
}) => {
  const [editing, setEditing] = useState(isNew);
  const [draft, setDraft] = useState({ ...nfr });
  const set = (field) => (val) => setDraft((p) => ({ ...p, [field]: val }));

  const handleSave = () => {
    if (!draft.id?.trim() || !draft.description?.trim()) return;
    isNew ? onSaveNew(draft) : (onEdit(nfr.id, draft), setEditing(false));
  };
  const handleCancel = () =>
    isNew ? onCancelNew() : (setDraft({ ...nfr }), setEditing(false));

  const isSelected = !nfr.disabled && selected;
  const cellBase = {
    padding: "0.625rem 0.75rem",
    borderBottom: `0.0625rem solid ${BORDER}`,
    verticalAlign: "top",
    opacity: nfr.disabled ? 0.45 : 1,
    background: nfr.disabled
      ? "#fafafa"
      : isSelected
        ? LIGHT_PURPLE
        : editing
          ? "#fdf8ff"
          : "transparent",
    transition: "background 0.2s",
    fontFamily: FONT_FAMILY,
  };

  return (
    <tr>
      <td
        style={{
          ...cellBase,
          width: 40,
          textAlign: "left",
          paddingLeft: 8,
          paddingRight: 4,
        }}
      >
        <TriCheckbox
          checked={isSelected}
          disabled={nfr.disabled || isNew}
          indeterminate={nfr.disabled}
          onChange={() => !nfr.disabled && !isNew && onToggle(nfr.id)}
          tooltip={
            nfr.disabled ? "Deleted" : isSelected ? "Deselect" : "Select"
          }
        />
      </td>
      <td style={{ ...cellBase, whiteSpace: "nowrap" }}>
        {isNew ? (
          <Chip
            label={draft.id}
            size="small"
            sx={{
              height: 22,
              fontSize: "0.7875rem",
              fontWeight: 700,
              borderRadius: "0.25rem",
              bgcolor: LIGHT_PURPLE,
              color: PURPLE,
            }}
          />
        ) : (
          <Box display="flex" flexDirection="column" gap={0.5}>
            <Chip
              label={nfr.id}
              size="small"
              sx={{
                height: 22,
                fontSize: "0.7875rem",
                fontWeight: 700,
                borderRadius: "0.25rem",
                bgcolor: nfr.disabled ? "#e2e8f0" : LIGHT_PURPLE,
                color: nfr.disabled ? MUTED : PURPLE,
              }}
            />

            {/* BE-driven is_deleted badge */}
            {nfr.disabled && (
              <Chip
                label="Deleted"
                size="small"
                sx={{
                  height: 18,
                  fontSize: "0.725rem",
                  bgcolor: "#fee2e2",
                  color: "#ef4444",
                  borderRadius: "0.25rem",
                }}
              />
            )}
            {/* BE-driven is_user_created badge */}
            {!nfr.disabled && nfr.is_user_created && <NewBadge />}
          </Box>
        )}
      </td>
      <td style={{ ...cellBase, whiteSpace: "nowrap" }}>
        {editing && !nfr.disabled ? (
          <Select
            size="small"
            displayEmpty
            value={draft.category ?? ""}
            onChange={(e) => set("category")(e.target.value)}
            sx={{
              fontSize: "0.9125rem",
              fontFamily: FONT_FAMILY,
              minWidth: 140,
              "& .MuiOutlinedInput-notchedOutline": {
                borderColor: BORDER,
              },
              "&:hover .MuiOutlinedInput-notchedOutline": {
                borderColor: PURPLE,
              },
              "&.Mui-focused .MuiOutlinedInput-notchedOutline": {
                borderColor: PURPLE,
              },
            }}
          >
            <MenuItem value="" disabled>
              <em style={{ color: MUTED, fontSize: "0.9125rem" }}>Select</em>
            </MenuItem>
            {CATEGORY_OPTIONS.map((opt) => (
              <MenuItem key={opt} value={opt} sx={{ fontSize: "0.9125rem" }}>
                {opt}
              </MenuItem>
            ))}
          </Select>
        ) : (
          <Typography
            sx={{
              fontSize: "0.9125rem",
              fontFamily: FONT_FAMILY,
              color: draft.category ? "inherit" : MUTED,
            }}
          >
            {draft.category || "—"}
          </Typography>
        )}
      </td>
      <td style={cellBase}>
        <EditableCell
          value={draft.description}
          editing={editing && !nfr.disabled}
          onChange={set("description")}
          multiline
          placeholder="Describe the requirement…"
        />
      </td>
      <td style={{ ...cellBase, whiteSpace: "nowrap" }}>
        <EditableSelect
          value={draft.status}
          editing={editing && false}
          onChange={set("status")}
          options={STATUS_OPTIONS}
          styleMap={statusStyle}
        />
      </td>
      <td style={{ ...cellBase, whiteSpace: "nowrap" }}>
        <EditableSelect
          value={draft.review_status}
          editing={editing && false}
          onChange={set("review_status")}
          options={REVIEW_STATUS_OPTIONS}
          styleMap={reviewStyle}
        />
      </td>
      <td
        style={{
          ...cellBase,
          wordBreak: "break-word",
          overflowWrap: "break-word",
        }}
      >
        <EditableCell
          value={draft.rationale}
          editing={editing && !nfr.disabled}
          onChange={set("rationale")}
          multiline
          placeholder="Why is this required?"
        />
      </td>
      <td style={{ ...cellBase, textAlign: "center", whiteSpace: "nowrap" }}>
        {!nfr.disabled ? (
          <Box display="flex" gap={0.5} justifyContent="center">
            {editing ? (
              <SaveCancelIcons
                onSave={handleSave}
                onCancel={handleCancel}
                disabled={!draft.id?.trim() || !draft.description?.trim()}
              />
            ) : (
              <EditDeleteIcons
                onEdit={() => setEditing(true)}
                onDelete={() => onDelete(nfr.id)}
              />
            )}
          </Box>
        ) : (
          <Box display="flex" gap={0.5} justifyContent="center">
            <UndoDeleteIcon onUndo={() => onUndo(nfr.id)} />
          </Box>
        )}
      </td>
    </tr>
  );
};

//SIA ROw
const SIARow = ({ sia, selected, onToggle }) => {
  const cellBase = {
    padding: "0.625rem 0.75rem",
    borderBottom: `0.0625rem solid ${BORDER}`,
    verticalAlign: "top",
    background: selected ? LIGHT_PURPLE : "transparent",
    transition: "background 0.2s",
    fontFamily: FONT_FAMILY,
    fontSize: "0.85rem",
  };

  return (
    <tr>
      <td
        style={{
          ...cellBase,
          width: 40,
          textAlign: "center",
          paddingLeft: 8,
          paddingRight: 4,
        }}
      >
        <Checkbox
          checked={selected}
          onChange={() => onToggle(sia.id)}
          size="small"
          icon={<CheckBoxOutlineBlankIcon sx={{ fontSize: "1.35rem" }} />}
          checkedIcon={<CheckBoxIcon sx={{ fontSize: "1.35rem", color: PURPLE }} />}
          sx={{ p: 0.5 }}
        />
      </td>

      {/* <td style={cellBase}>
        <Typography fontSize="0.85rem">{sia.id}</Typography>
      </td> */}

      <td style={cellBase}>
        <Typography fontSize="0.85rem" sx={{ wordBreak: "break-word" }}>
          {sia.a}
        </Typography>
      </td>

      <td style={cellBase}>
        <Typography fontSize="0.85rem" sx={{ wordBreak: "break-word" }}>
          {sia.b}
        </Typography>
      </td>

      <td style={cellBase}>
        <Typography fontSize="0.85rem" sx={{ wordBreak: "break-word" }}>
          {sia.r}
        </Typography>
      </td>
    </tr>
  );
};

// ─── SIA Detail Modal ─────────────────────────────────────────────────────────
const SIADetailModal = ({ open, onClose, sia }) => {
  if (!sia) return null;
  return (
    <Modal
      open={open}
      onClose={onClose}
      sx={{
        fontFamily: `${FONT_FAMILY} !important`,
        "&, & *": { fontFamily: `${FONT_FAMILY} !important` },
      }}
    >
      <Box
        sx={{
          position: "absolute",
          top: "50%",
          left: "50%",
          transform: "translate(-50%, -50%)",
          bgcolor: "background.paper",
          borderRadius: "0.75rem",
          boxShadow: "0 1.25rem 3.75rem rgba(0,0,0,0.18)",
          p: 3,
          maxWidth: 520,
          width: "90%",
          outline: "none",
        }}
      >
        <Box
          display="flex"
          alignItems="flex-start"
          justifyContent="space-between"
          mb={2}
        >
          <Typography
            fontSize="1rem"
            fontWeight={700}
            color="text.primary"
            lineHeight={1.5}
            sx={{ wordBreak: "break-word", flex: 1, pr: 2 }}
          >
            {extractType(sia.a)} - {extractLabel(sia.a)}
          </Typography>
          <IconButton
            size="small"
            onClick={onClose}
            sx={{ ...mutedIconBtn, flexShrink: 0 }}
          >
            <CloseIcon sx={{ fontSize: "1.35rem" }} />
          </IconButton>
        </Box>
        <Box
          sx={{
            p: 1.5,
            borderRadius: "0.5rem",
            bgcolor: "#f8fafc",
            border: `0.09375rem solid ${BORDER}`,
          }}
        >
          <Typography
            fontSize="0.9125rem"
            color="text.secondary"
            lineHeight={1.7}
            sx={{ wordBreak: "break-word" }}
          >
            {extractType(sia.b)} - {extractLabel(sia.b)}
          </Typography>
        </Box>
        <Box display="flex" alignItems="center" gap={1} mt={2}>
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 0.5,
              px: 1.5,
              py: 0.4,
              borderRadius: "0.375rem",
              bgcolor: "#f1f5f9",
              border: `0.0625rem solid ${BORDER}`,
              fontSize: "0.7875rem",
              fontWeight: 700,
              color: MUTED,
              letterSpacing: "0.025rem",
            }}
          >
            <AccountTreeOutlinedIcon sx={{ fontSize: "0.85rem" }} />
            {sia.r}
          </Box>
        </Box>
      </Box>
    </Modal>
  );
};

// ─── SIA Card ─────────────────────────────────────────────────────────────────
const SIACard = ({ sia, selected, onToggle, onOpenModal }) => {
  const bLabel = extractLabel(sia.b);
  const isTruncated = bLabel.length > B_LABEL_CHAR_LIMIT;
  const truncatedBLabel = isTruncated
    ? bLabel.slice(0, B_LABEL_CHAR_LIMIT).trimEnd() + "…"
    : bLabel;

  return (
    <Box
      onClick={() => onToggle(sia.id)}
      sx={{
        p: 1.5,
        px: 2,
        borderRadius: "0.5rem",
        border: "0.09375rem solid",
        cursor: "pointer",
        transition: "all 0.18s",
        borderColor: selected ? PURPLE : BORDER,
        bgcolor: selected ? LIGHT_PURPLE : "background.paper",
        "&:hover": {
          borderColor: PURPLE,
          boxShadow: "0 0 0 0.1875rem rgba(124,58,237,0.07)",
        },
      }}
    >
      <Box display="flex" alignItems="flex-start" gap={1.5}>
        <Checkbox
          checked={selected}
          onChange={() => onToggle(sia.id)}
          onClick={(e) => e.stopPropagation()}
          icon={<CheckBoxOutlineBlankIcon sx={{ fontSize: "1.35rem" }} />}
          checkedIcon={<CheckBoxIcon sx={{ fontSize: "1.35rem", color: PURPLE }} />}
          size="small"
          sx={{ mt: 0.2, p: 0.5, flexShrink: 0 }}
        />
        <Box flex={1} minWidth={0}>
          <Typography
            fontSize="0.9125rem"
            fontWeight={700}
            color="text.primary"
            lineHeight={1.5}
            sx={{ wordBreak: "break-word", mb: 0.6 }}
          >
            {extractType(sia.a)} - {extractLabel(sia.a)}
          </Typography>
          <Typography
            fontSize="0.85rem"
            color="text.secondary"
            lineHeight={1.6}
            sx={{ wordBreak: "break-word", mb: 0.6 }}
          >
            {extractType(sia.b)}-{truncatedBLabel}
            {isTruncated && (
              <Box
                component="span"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenModal(sia);
                }}
                sx={{
                  ml: 0.5,
                  color: PURPLE,
                  fontWeight: 600,
                  fontSize: "0.7875rem",
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                  "&:hover": { textDecoration: "underline" },
                }}
              >
                see more
              </Box>
            )}
          </Typography>
          <Box
            sx={{
              display: "inline-flex",
              alignItems: "center",
              gap: 0.5,
              px: 1,
              py: 0.25,
              borderRadius: "0.3125rem",
              bgcolor: "#f1f5f9",
              border: `0.0625rem solid ${BORDER}`,
              fontSize: "0.725rem",
              fontWeight: 700,
              color: MUTED,
              letterSpacing: "0.025rem",
              mt: 1,
              mb: 0.5,
            }}
          >
            <AccountTreeOutlinedIcon sx={{ fontSize: "0.7875rem" }} />
            {sia.r}
          </Box>
        </Box>
      </Box>
    </Box>
  );
};

// ─── Custom Hook: list selection logic ───────────────────────────────────────
const useSelectable = (initialItems, getId = (i) => i.id) => {
  const normalise = (items) =>
    items.map((i) => ({
      ...i,
      disabled: i.is_deleted ?? false,
      is_edited: i.is_edited ?? false,
    }));

  const seedSelected = (items) =>
    items
      .filter((i) => {
        if (i.is_deleted) return false;
        return i.is_selected ?? true;
      })
      .map(getId);

  const [items, setItems] = useState(() => normalise(initialItems));
  const [selected, setSelected] = useState(() => seedSelected(initialItems));

  useEffect(() => {
    setItems(normalise(initialItems));
    setSelected(seedSelected(initialItems));
  }, [initialItems]);

  const active = items.filter((i) => !i.disabled);
  const allSelected =
    active.length > 0 && active.every((i) => selected.includes(getId(i)));
  const selectedCount = selected.filter((id) =>
    items.find((i) => getId(i) === id && !i.disabled),
  ).length;

  const toggle = (id) =>
    setSelected((p) =>
      p.includes(id) ? p.filter((x) => x !== id) : [...p, id],
    );

  const toggleAll = () =>
    allSelected
      ? setSelected((p) =>
          p.filter((id) => !active.find((i) => getId(i) === id)),
        )
      : setSelected((p) => [...new Set([...p, ...active.map(getId)])]);

  const softDelete = (id) => {
    const wasSelected = selected.includes(id);
    setItems((p) =>
      p.map((i) =>
        getId(i) === id
          ? { ...i, disabled: true, _wasSelected: wasSelected }
          : i,
      ),
    );
    setSelected((p) => p.filter((x) => x !== id));
  };

  const undoDelete = (id) => {
    setItems((p) =>
      p.map((i) => {
        if (getId(i) !== id) return i;
        const { _wasSelected, ...rest } = i;
        return { ...rest, disabled: false };
      }),
    );
    const restored = items.find((i) => getId(i) === id);
    if (restored?._wasSelected) {
      setSelected((p) => (p.includes(id) ? p : [...p, id]));
    }
  };

  return {
    items,
    setItems,
    selected,
    setSelected,
    active,
    allSelected,
    selectedCount,
    toggle,
    toggleAll,
    softDelete,
    undoDelete,
  };
};

// ─── Helper: compute isDirty by comparing current state to original BE data ──
const computeIsDirty = ({
  acItems,
  acSelected,
  originalAC,
  nfrItems,
  nfrSelected,
  originalNFR,
  siaItems,
  siaSelected,
  originalSIA,
  hasPastIncidents,
  hasPastImpact,
  hasRiskRank,
  originalPastIncident,
  originalPastImpact,
  originalRiskRank,
}) => {
  // Original selected IDs (non-deleted items that were selected by BE)
  const originalACSelected = new Set(
    originalAC
      .filter((i) => !i.is_deleted && (i.is_selected ?? true))
      .map((i) => i.id),
  );
  const originalNFRSelected = new Set(
    originalNFR
      .filter((i) => !i.is_deleted && (i.is_selected ?? true))
      .map((i) => i.id),
  );
  const originalSIASelected = new Set(
    originalSIA.filter((s) => s.is_selected ?? true).map((s) => s.id),
  );

  // Check AC: any new items, any deleted, any text changed, any selection changed
  const originalACIds = new Set(originalAC.map((i) => i.id));
  for (const item of acItems) {
    const isNewItem = !originalACIds.has(item.id);
    if (isNewItem) return true; // user-added item → dirty
    const orig = originalAC.find((o) => o.id === item.id);
    // soft-deleted an originally-existing item
    if (item.disabled !== (orig.is_deleted ?? false)) return true;
    // text changed vs original
    if (!item.disabled && item.text !== orig.text) return true;
    // selection changed vs original
    const currentlySelected = acSelected.includes(item.id);
    const wasSelected = originalACSelected.has(item.id);
    if (!item.disabled && currentlySelected !== wasSelected) return true;
  }

  // Check NFR: any new items, any deleted, any content changed, any selection changed
  const originalNFRIds = new Set(originalNFR.map((i) => i.id));
  for (const item of nfrItems) {
    const isNewItem = !originalNFRIds.has(item.id);
    if (isNewItem) return true;
    const orig = originalNFR.find((o) => o.id === item.id);
    if (item.disabled !== (orig.is_deleted ?? false)) return true;
    if (!item.disabled && item.description !== orig.description) return true;
    if (!item.disabled && item.rationale !== orig.rationale) return true;
    const currentlySelected = nfrSelected.includes(item.id);
    const wasSelected = originalNFRSelected.has(item.id);
    if (!item.disabled && currentlySelected !== wasSelected) return true;
    if (!item.disabled && item.description !== orig.description) return true;
    if (!item.disabled && item.rationale !== orig.rationale) return true;
    if (!item.disabled && (item.category ?? "") !== (orig.category ?? ""))
      return true;
  }

  // Check SIA selection
  for (const sia of siaItems) {
    const currentlySelected = siaSelected.includes(sia.id);
    const wasSelected = originalSIASelected.has(sia.id);
    if (currentlySelected !== wasSelected) return true;
  }

  // Check boolean flags
  if (hasPastIncidents !== originalPastIncident) return true;
  if (hasPastImpact !== originalPastImpact) return true;
  if (hasRiskRank !== originalRiskRank) return true;

  // In the NFR loop inside computeIsDirty

  return false;
};

// ─── Main Component ───────────────────────────────────────────────────────────
const TestIdeasInput = ({
  storyId = "",
  response,
  run,
  s2dStorySrNo,
  emailId,
  isSkipUplift = false,
  updateStatus,
}) => {
  console.log(response)
  const {
    acceptanceCriteria: acceptanceCriteriaDetails = [],
    nfrs: nfrsDetails = [],
    impacted_path_triplets: impacted_path_triplets = [],
    isNfrsAllowed = true,
    pastIncident = true,
    pastImpact = true,
    riskRank = true,
  } = response;

  // Keep a stable ref to the original BE data for dirty comparison.
  // Updated only when response changes (same as useEffect deps in useSelectable).
  const originalACRef = useRef(acceptanceCriteriaDetails);
  const originalNFRRef = useRef(nfrsDetails);
  const originalSIARef = useRef(impacted_path_triplets);
  const originalPastIncidentRef = useRef(pastIncident);
  const originalPastImpactRef = useRef(pastImpact);
  const originalRiskRankRef = useRef(riskRank);

  useEffect(() => {
    originalACRef.current = acceptanceCriteriaDetails;
    originalNFRRef.current = nfrsDetails;
    originalSIARef.current = impacted_path_triplets;
    originalPastIncidentRef.current = pastIncident;
    originalPastImpactRef.current = pastImpact;
    originalRiskRankRef.current = riskRank;
  }, [
    acceptanceCriteriaDetails,
    nfrsDetails,
    impacted_path_triplets,
    pastIncident,
    pastImpact,
    riskRank,
  ]);

  const [isSaving, setIsSaving] = useState(false);

  const handleSaveDetails = async () => {
    setIsSaving(true);
    try {
      const data = buildPayload();
      const res = await saveTestScenarios({
        s2dStorySrNo,
        emailId,
        rows: data,
        agent_id: 2,
        io_direction: "test_idea_input",
      });

      originalACRef.current = ac.items.map((i) => ({
        ...i,
        is_deleted: i.disabled,
        is_selected: !i.disabled && ac.selected.includes(i.id),
      }));
      originalNFRRef.current = nfr.items.map((i) => ({
        ...i,
        is_deleted: i.disabled,
        is_selected: !i.disabled && nfr.selected.includes(i.id),
      }));
      originalSIARef.current = siaItems.map((s) => ({
        ...s,
        is_selected: siaSelected.includes(s.id),
      }));
      originalPastIncidentRef.current = hasPastIncidents;
      originalPastImpactRef.current = hasPastImpact;
      originalRiskRankRef.current = hasRiskRank;
    } catch (err) {
      console.error("Save Details failed:", err);
    } finally {
      setIsSaving(false); // ✅ now runs only after the API call resolves/rejects
    }
  };
  // AC state
  const ac = useSelectable(acceptanceCriteriaDetails);
  const [acExpanded, setAcExpanded] = useState(true);
  const [addingAC, setAddingAC] = useState(false);
  const [newACText, setNewACText] = useState("");

  const acToggle = (id) => ac.toggle(id);
  const acToggleAll = () => ac.toggleAll();
  const acSoftDelete = (id) => ac.softDelete(id);
  const acUndoDelete = (id) => ac.undoDelete(id);

  const editAC = (id, text) => {
    ac.setItems((p) =>
      p.map((i) => {
        if (i.id !== id) return i;
        // ── FIX 1: is_edited is true only when text differs from the original BE value ──
        const originalText =
          originalACRef.current.find((o) => o.id === id)?.text ?? i.text;
        return { ...i, text, is_edited: text !== originalText };
      }),
    );
  };

  const addAC = () => {
    if (!newACText.trim()) return;
    const nextId = `AC${ac.items.length + 1}`;
    ac.setItems((p) => [
      ...p,
      {
        id: nextId,
        text: newACText.trim(),
        disabled: false,
        is_user_created: true,
        is_deleted: false,
        is_selected: true,
      },
    ]);
    ac.setSelected((p) => [...p, nextId]);
    setNewACText("");
    setAddingAC(false);
  };

  // NFR state
  const nfr = useSelectable(nfrsDetails);
  const [nfrExpanded, setNfrExpanded] = useState(true);
  const [addingNFR, setAddingNFR] = useState(false);
  const deletedNFR = nfr.items.filter((i) => i.disabled).length;

  const nfrToggle = (id) => nfr.toggle(id);
  const nfrToggleAll = () => nfr.toggleAll();
  const nfrSoftDelete = (id) => nfr.softDelete(id);
  const nfrUndoDelete = (id) => nfr.undoDelete(id);

  const editNFR = (id, updated) => {
    nfr.setItems((p) =>
      p.map((i) => {
        if (i.id !== id) return i;
        // ── FIX 1: is_edited is true only when content differs from original BE value ──
        const original = originalNFRRef.current.find((o) => o.id === id);
        const isEdited = original
          ? updated.description !== original.description ||
            updated.rationale !== original.rationale ||
            (updated.category ?? "") !== (original.category ?? "")
          : false;
        return { ...i, ...updated, is_edited: isEdited };
      }),
    );
  };

  const saveNewNFR = (draft) => {
    if (nfr.items.some((i) => i.id === draft.id.trim())) {
      showAlert(`ID "${draft.id}" already exists.`);
      return;
    }
    nfr.setItems((p) => [
      ...p,
      {
        ...draft,
        id: draft.id.trim(),
        disabled: false,
        is_user_created: true,
        is_deleted: false,
        is_selected: true,
      },
    ]);
    nfr.setSelected((p) => [...p, draft.id.trim()]);
    setAddingNFR(false);
  };

  // SIA state
  const [siaItems, setSiaItems] = useState(impacted_path_triplets);
  const [siaSelected, setSiaSelected] = useState(() =>
    impacted_path_triplets
      .filter((s) => s.is_selected ?? true)
      .map((s) => s.id),
  );
  const [siaExpanded, setSiaExpanded] = useState(true);
  const [siaModalItem, setSiaModalItem] = useState(null);

  useEffect(() => {
    setSiaItems(impacted_path_triplets);
    setSiaSelected(
      impacted_path_triplets
        .filter((s) => s.is_selected ?? true)
        .map((s) => s.id),
    );
  }, [impacted_path_triplets]);

  const allSIASelected =
    siaItems.length > 0 && siaItems.every((i) => siaSelected.includes(i.id));

  const toggleSIA = (id) =>
    setSiaSelected((p) =>
      p.includes(id) ? p.filter((x) => x !== id) : [...p, id],
    );

  const toggleAllSIA = () =>
    allSIASelected
      ? setSiaSelected([])
      : setSiaSelected(siaItems.map((i) => i.id));

  // ── Boolean context flags — seeded from response, kept in sync ──────────
  const [hasPastIncidents, setHasPastIncidents] = useState(pastIncident);
  const [hasPastImpact, setHasPastImpact] = useState(pastImpact);
  const [hasRiskRank, setHasRiskRank] = useState(riskRank);

  useEffect(() => {
    setHasPastIncidents(pastIncident);
    setHasPastImpact(pastImpact);
    setHasRiskRank(riskRank);
  }, [pastIncident, pastImpact, riskRank]);

  const togglePastIncidents = () => setHasPastIncidents((v) => !v);
  const togglePastImpact = () => setHasPastImpact((v) => !v);
  const toggleRiskRank = () => setHasRiskRank((v) => !v);

  // ── FIX 2: isDirty derived by comparing current state to original BE data ──
  const isDirty = computeIsDirty({
    acItems: ac.items,
    acSelected: ac.selected,
    originalAC: originalACRef.current,
    nfrItems: nfr.items,
    nfrSelected: nfr.selected,
    originalNFR: originalNFRRef.current,
    siaItems,
    siaSelected,
    originalSIA: originalSIARef.current,
    hasPastIncidents,
    hasPastImpact,
    hasRiskRank,
    originalPastIncident: originalPastIncidentRef.current,
    originalPastImpact: originalPastImpactRef.current,
    originalRiskRank: originalRiskRankRef.current,
  });

  // Payload
  const buildPayload = () => {
    const originalACIds = acceptanceCriteriaDetails.map((a) => a.id);
    const originalNFRIds = nfrsDetails.map((n) => n.id);
    const payload = {
      acceptanceCriteria: ac.items.map((i) => ({
        id: i.id,
        text: i.text,
        is_deleted: i.disabled,
        is_selected: !i.disabled && ac.selected.includes(i.id),
        is_user_created: !originalACIds.includes(i.id),
        is_edited: i.is_edited ?? false,
      })),
      nfrs: nfr.items.map((i) => ({
        id: i.id,
        category: i.category,
        description: i.description,
        status: i.status,
        review_status: i.review_status,
        rationale: i.rationale,
        is_deleted: i.disabled,
        is_selected: !i.disabled && nfr.selected.includes(i.id),
        is_user_created: !originalNFRIds.includes(i.id),
        is_edited: i.is_edited ?? false,
      })),
      impacted_path_triplets: siaItems.map((s) => ({
        is_selected: siaSelected.includes(s.id),
        id: s.id,
        a: s.a,
        b: s.b,
        r: s.r,
      })),
      isNfrsAllowed: isNfrsAllowed,
      pastIncident: hasPastIncidents,
      pastImpact: hasPastImpact,
      riskRank: hasRiskRank,
    };
    return payload;
  };

  // const handleRunIdeas = () => {
  //   run("initiate", 2);
  // };

  const handleRunIdeas = async () => {
  
    if (!isSkipUplift) {
      const hasSelectedAC = ac.selected.some((id) =>
        ac.items.find((i) => i.id === id && !i.disabled),
      );
      if (!hasSelectedAC) {
        showAlert(
          "Please select at least one Acceptance Criteria to Generate Test Ideas.",
        );
        return;
      }
    }
    if (isSkipUplift && updateStatus) {
      const ok = await updateStatus(1, "skipped", false);
      if (!ok) return;
    }
    run("initiate", 2);
  };

  const storySubtitle = (label) => (
    <>
      {label} <b style={{ textDecoration: "underline" }}>{storyId}</b>
    </>
  );

  return (
    <Box sx={{ position: "relative" }}>
      <Card
        sx={{
          p: 2,
          mb: 1,
          borderRadius: "0.75rem",
          boxShadow: 1,
          fontFamily: `${FONT_FAMILY} !important`,
          "&, & *": { fontFamily: `${FONT_FAMILY} !important` },
        }}
      >
        <CardContent sx={{ p: "0 !important" }}>
          {!isSkipUplift && (
            <>
              {/* ══ SECTION 1 — Acceptance Criteria ══ */}
              <SectionHeader
                title="Acceptance Criteria"
                subtitle={storySubtitle("Criteria to generate test ideas for:")}
                badges={countChip(`${ac.selectedCount} selected`)}
                controls={
                  <ExpandToggle
                    expanded={acExpanded}
                    onToggle={() => setAcExpanded((v) => !v)}
                  />
                }
              />
              <Divider sx={{ mb: 0.1 }} />
              <SectionToolbar
                allSelected={ac.allSelected}
                onToggleAll={acToggleAll}
              />
              <Collapse in={acExpanded}>
                <Box>
                  {ac.items.map((item) => (
                    <ACRow
                      key={item.id}
                      ac={item}
                      selected={ac.selected.includes(item.id)}
                      disabled={item.disabled}
                      onToggle={acToggle}
                      onEdit={editAC}
                      onDelete={acSoftDelete}
                      onUndo={acUndoDelete}
                    />
                  ))}
                  {addingAC && (
                    <Box
                      sx={{
                        p: 1.5,
                        px: 2,
                        borderRadius: "0.5rem",
                        border: `0.09375rem dashed ${PURPLE}`,
                        bgcolor: LIGHT_PURPLE,
                        mb: 1,
                      }}
                    >
                      <Typography
                        fontSize="0.85rem"
                        fontWeight={600}
                        color={PURPLE}
                        mb={1}
                      >
                        New Acceptance Criteria
                      </Typography>
                      <TextField
                        multiline
                        fullWidth
                        size="small"
                        placeholder="Given … When … Then …"
                        value={newACText}
                        autoFocus
                        onChange={(e) => setNewACText(e.target.value)}
                        sx={{
                          mb: 1,
                          ...inputSx({ fontSize: "0.9125rem", bgcolor: "#fff" }),
                        }}
                      />
                      <Box display="flex" gap={1} justifyContent="flex-end">
                        <Button
                          size="small"
                          onClick={() => {
                            setAddingAC(false);
                            setNewACText("");
                          }}
                          sx={{
                            fontSize: "0.85rem",
                            color: "#64748b",
                            textTransform: "none",
                            borderRadius: "0.375rem",
                          }}
                        >
                          Cancel
                        </Button>
                        <Button
                          size="small"
                          variant="contained"
                          onClick={addAC}
                          disabled={!newACText.trim()}
                          sx={{
                            fontSize: "0.85rem",
                            textTransform: "none",
                            borderRadius: "0.375rem",
                            bgcolor: PURPLE,
                            "&:hover": { bgcolor: "#6b2bda" },
                          }}
                        >
                          Add
                        </Button>
                      </Box>
                    </Box>
                  )}
                </Box>
                <SectionToolbar
                  isAllSelectRequired={false}
                  right={
                    <Button
                      disabled={addingAC}
                      size="small"
                      startIcon={<AddCircleOutlineIcon sx={{ fontSize: "1.35rem" }} />}
                      onClick={() => {
                        setAddingAC(true);
                        setAcExpanded(true);
                      }}
                      sx={purpleTextBtn}
                    >
                      Add Criteria
                    </Button>
                  }
                />
              </Collapse>
              {!acExpanded && (
                <CollapsedBar
                  onClick={() => setAcExpanded(true)}
                  label={`${ac.items.length} criteria (${
                    ac.items.filter((i) => i.disabled).length
                  } deleted)`}
                />
              )}

              {/* ══ SECTION 2 — Non-Functional Requirements ══ */}
              {isNfrsAllowed && (
                <>
                  <Divider sx={{ my: 0.5 }} />
                  <SectionHeader
                    title="Non-Functional Requirements"
                    subtitle={storySubtitle("NFRs associated with:")}
                    badges={<>{countChip(`${nfr.selectedCount} selected`)}</>}
                    controls={
                      <ExpandToggle
                        expanded={nfrExpanded}
                        onToggle={() => setNfrExpanded((v) => !v)}
                      />
                    }
                  />
                  <Divider sx={{ mb: 0.1 }} />
                  <SectionToolbar
                    allSelected={nfr.allSelected}
                    onToggleAll={nfrToggleAll}
                  />
                  <Collapse in={nfrExpanded}>
                    <Box
                      sx={{
                        overflowX: "auto",
                        borderRadius: "0.5rem",
                        border: `0.09375rem solid ${BORDER}`,
                      }}
                    >
                      <table
                        style={{
                          width: "100%",
                          borderCollapse: "collapse",
                        }}
                      >
                        <thead>
                          <tr>
                            <th
                              style={{
                                textAlign: "center",
                                padding: "0.5625rem 0.5rem",
                                width: 40,
                                borderBottom: `0.09375rem solid ${BORDER}`,
                                background: "#f8fafc",
                                fontFamily: FONT_FAMILY,
                              }}
                            >
                              <Checkbox
                                checked={nfr.allSelected}
                                indeterminate={
                                  nfr.selectedCount > 0 && !nfr.allSelected
                                }
                                onChange={nfrToggleAll}
                                size="small"
                                icon={<CheckBoxOutlineBlankIcon sx={{ fontSize: "1.35rem" }} />}
                                checkedIcon={
                                  <CheckBoxIcon
                                    sx={{ fontSize: "1.35rem", color: PURPLE }}
                                  />
                                }
                                sx={{
                                  p: 0.5,
                                  "& .MuiCheckbox-indeterminate": { color: PURPLE },
                                }}
                              />
                            </th>
                            <TH width="6.25rem" textAlign="center">
                              ID
                            </TH>
                            <TH width="6.25rem">CATEGORY</TH>
                            <TH width="28%">DESCRIPTION</TH>
                            <TH width="6.25rem">STATUS</TH>
                            <TH width="6.25rem">REVIEW STATUS</TH>
                            <TH width="28%">RATIONALE</TH>
                            <TH width="5rem">ACTIONS</TH>
                          </tr>
                        </thead>
                        <tbody>
                          {nfr.items.map((item) => (
                            <NFRRow
                              key={item.id}
                              nfr={item}
                              selected={nfr.selected.includes(item.id)}
                              onToggle={nfrToggle}
                              onEdit={editNFR}
                              onDelete={nfrSoftDelete}
                              onUndo={nfrUndoDelete}
                            />
                          ))}
                          {addingNFR && (
                            <NFRRow
                              nfr={{
                                ...BLANK_NFR,
                                id: `NFR${(nfr || []).items.length + 1}`, // ← auto-increment
                              }}
                              selected={false}
                              onToggle={() => {}}
                              onEdit={() => {}}
                              onDelete={() => {}}
                              isNew
                              onSaveNew={saveNewNFR}
                              onCancelNew={() => setAddingNFR(false)}
                            />
                          )}
                          {nfr.items.length === 0 && !addingNFR && (
                            <tr>
                              <td
                                colSpan={7}
                                style={{
                                  padding: "1.5rem 0.75rem",
                                  textAlign: "center",
                                  fontSize: "0.9125rem",
                                  color: MUTED,
                                }}
                              >
                                No NFRs yet.{" "}
                                <span
                                  style={{
                                    color: PURPLE,
                                    fontWeight: 600,
                                    cursor: "pointer",
                                  }}
                                  onClick={() => setAddingNFR(true)}
                                >
                                  Add one →
                                </span>
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </Box>
                    <SectionToolbar
                      isAllSelectRequired={false}
                      right={
                        <Button
                          size="small"
                          startIcon={<AddCircleOutlineIcon sx={{ fontSize: "1.35rem" }} />}
                          disabled={addingNFR}
                          onClick={() => {
                            setAddingNFR(true);
                            setNfrExpanded(true);
                          }}
                          sx={purpleTextBtn}
                        >
                          Add NFR
                        </Button>
                      }
                    />
                  </Collapse>
                  {!nfrExpanded && (
                    <CollapsedBar
                      onClick={() => setNfrExpanded(true)}
                      label={` ${nfr.active.length} NFR${nfr.active.length !== 1 ? "s" : ""} (${deletedNFR} deleted)`}
                    />
                  )}
                </>
              )}
            </>
          )}

          {/* ══ SECTION 3 — SIA ══ */}
          {!isSkipUplift && <Divider sx={{ my: 0.5 }} />}
          <SectionHeader
            title="System Impact Analysis (SIA)"
            subtitle={storySubtitle(
              "Relationships and impacts associated with:",
            )}
            badges={countChip(`${siaSelected.length} selected`)}
            controls={
              <ExpandToggle
                expanded={siaExpanded}
                onToggle={() => setSiaExpanded((v) => !v)}
              />
            }
          />
          <Divider sx={{ mb: 0.1 }} />
          <SectionToolbar
            allSelected={allSIASelected}
            onToggleAll={toggleAllSIA}
          />
          <Collapse in={siaExpanded}>
            <Box
              sx={{
                display: "flex",
                flexDirection: "column",
                gap: 0.25,
              }}
            >
              {/* Header */}
              <Box
                sx={{
                  display: "grid",
                  gridTemplateColumns: "3.125rem 0.4fr 0.25fr 0.5fr",
                  alignItems: "center",
                  // px: 2,
                  py: 0.75,
                  borderRadius: "0.5rem",
                  background: "#f8fafc",
                  border: `0.09375rem solid ${BORDER}`,
                  fontWeight: 600,
                  fontFamily: FONT_FAMILY,
                }}
              >
                <Box display="flex" justifyContent="center">
                  <Checkbox
                    checked={allSIASelected}
                    indeterminate={siaSelected.length > 0 && !allSIASelected}
                    onChange={toggleAllSIA}
                    size="small"
                    icon={<CheckBoxOutlineBlankIcon sx={{ fontSize: "1.35rem" }} />}
                    checkedIcon={
                      <CheckBoxIcon sx={{ fontSize: "1.35rem", color: PURPLE }} />
                    }
                    sx={{
                      p: 0.5,
                      "& .MuiCheckbox-indeterminate": {
                        color: PURPLE,
                      },
                    }}
                  />
                </Box>

                <Typography fontWeight={600}>Source</Typography>
                <Typography fontWeight={600} sx={{ paddingLeft: 2 }}>
                  Relationship
                </Typography>
                <Typography fontWeight={600}>Target</Typography>
              </Box>

              {/* Rows */}
              {siaItems.map((sia) => (
                <Box
                  key={sia.id}
                  sx={{
                    display: "grid",
                    gridTemplateColumns: "3.125rem 0.4fr 0.25fr 0.5fr",
                    alignItems: "center",
                    // gap: 2,
                    // px: 2,
                    py: 0,
                    border: `0.09375rem solid ${
                      siaSelected.includes(sia.id) ? PURPLE : BORDER
                    }`,
                    borderRadius: "0.5rem",
                    backgroundColor: siaSelected.includes(sia.id)
                      ? LIGHT_PURPLE
                      : "#fff",
                    boxShadow: "0 0.125rem 0.5rem rgba(0,0,0,0.05)",

                    "&:hover": {
                      boxShadow: "0 0.25rem 0.75rem rgba(0,0,0,0.08)",
                    },
                  }}
                >
                  <Box display="flex" justifyContent="center">
                    <Checkbox
                      checked={siaSelected.includes(sia.id)}
                      onChange={() => toggleSIA(sia.id)}
                      size="small"
                      icon={<CheckBoxOutlineBlankIcon sx={{ fontSize: "1.35rem" }} />}
                      checkedIcon={
                        <CheckBoxIcon sx={{ fontSize: "1.35rem", color: PURPLE }} />
                      }
                    />
                  </Box>

                  <Typography variant="body2" sx={{ fontSize: "0.9125rem" }}>
                    {sia.a || "-"}
                  </Typography>

                  <Typography
                    variant="body2"
                    sx={{
                      display: "inline-block",
                      px: 1.5,
                      py: 0.5,
                      fontSize: "0.85rem",
                      fontWeight: 500,
                      backgroundColor: "#EEF1FA",
                      borderRadius: "0.5rem",
                      width: "fit-content",
                    }}
                  >
                    {sia.r || "-"}
                  </Typography>

                  <Typography variant="body2" sx={{ fontSize: "0.9125rem" }}>
                    {sia.b || "-"}
                  </Typography>
                </Box>
              ))}

              {/* Empty state */}
              {siaItems.length === 0 && (
                <Box
                  sx={{
                    py: 4,
                    textAlign: "center",
                    border: `0.09375rem dashed ${BORDER}`,
                    borderRadius: "0.5rem",
                    color: MUTED,
                  }}
                >
                  <Typography variant="body2">
                    No SIA records available
                  </Typography>
                </Box>
              )}
            </Box>
          </Collapse>
          {!siaExpanded && (
            <CollapsedBar
              onClick={() => setSiaExpanded(true)}
              label={` ${siaItems.length} SIA `}
            />
          )}

          {/* ══ SECTION 4 — Additional Context ══ */}
          <Divider sx={{ my: 0.5 }} />
          <Box>
            <Box display="flex" alignItems="center" gap={0.5} mb={0.5}>
              <Typography variant="h6" fontWeight={700} fontSize="1rem">
                Additional Context
              </Typography>
              <InfoModalIcon
                title="Additional Context"
                text="Analyses the Knowledge Graph to identify additional functional areas that may be impacted by the current user story and should be considered during test idea generation. This includes relevant historical defects and incidents, as well as existing requirements that may be impacted by the proposed change."
              />
            </Box>
            <Box display="flex" gap={2} flexWrap="wrap">
              {[
                {
                  label: "Consider Past Incidents / Defects",
                  value: hasPastIncidents,
                  onToggle: togglePastIncidents,
                },
                {
                  label: "Consider Past Impact Requirements",
                  value: hasPastImpact,
                  onToggle: togglePastImpact,
                },
              ].map(({ label, value, onToggle }) => (
                <Box
                  key={label}
                  onClick={onToggle}
                  sx={{
                    display: "flex",
                    alignItems: "center",
                    gap: 1.5,
                    px: 2.5,
                    py: 1.5,
                    borderRadius: "0.5rem",
                    cursor: "pointer",
                    border: "0.09375rem solid",
                    borderColor: value ? PURPLE : BORDER,
                    bgcolor: value ? LIGHT_PURPLE : "background.paper",
                    transition: "all 0.18s",
                    "&:hover": { borderColor: PURPLE },
                    minWidth: 220,
                  }}
                >
                  <Typography
                    fontSize="0.9125rem"
                    fontWeight={600}
                    color={value ? PURPLE : "text.primary"}
                  >
                    {label}
                  </Typography>
                  {value && (
                    <Chip
                      label="✓"
                      size="small"
                      color="#6b2bda"
                      sx={{ ml: "auto", height: 20, fontSize: "0.725rem" }}
                    />
                  )}
                </Box>
              ))}
            </Box>
          </Box>

          {/* SECTION 5 - New BOOLEAN Flag */}
          <Divider sx={{ my: 0.5 }} />
          <Box>
            <Box display="flex" alignItems="center" gap={0.5} mb={0.5}>
              <Typography variant="h6" fontWeight={700} fontSize="1rem">
                Risk Rank
              </Typography>
              <InfoModalIcon
                title="Risk Rank"
                text="Assigns a standardized risk classification to each generated test scenario based on its potential impact and criticality, enabling testers to prioritize test execution effectively and optimize test coverage."
              />
            </Box>

            <Box display="flex" gap={2} flexWrap="wrap">
              {[
                {
                  label: "Consider Risk Rank",
                  value: hasRiskRank,
                  onToggle: toggleRiskRank,
                },
                ,
              ].map(({ label, value, onToggle }) => (
                <Box
                  key={label}
                  onClick={onToggle}
                  sx={{
                    display: "flex",
                    alignItems: "center",
                    gap: 1.5,
                    px: 2.5,
                    py: 1.5,
                    borderRadius: "0.5rem",
                    cursor: "pointer",
                    border: "0.09375rem solid",
                    borderColor: value ? PURPLE : BORDER,
                    bgcolor: value ? LIGHT_PURPLE : "background.paper",
                    transition: "all 0.18s",
                    "&:hover": { borderColor: PURPLE },
                    minWidth: 220,
                  }}
                >
                  <Typography
                    fontSize="0.9125rem"
                    fontWeight={600}
                    color={value ? PURPLE : "text.primary"}
                  >
                    {label}
                  </Typography>
                  {value && (
                    <Chip
                      label="✓"
                      size="small"
                      color="#6b2bda"
                      sx={{ ml: "auto", height: 20, fontSize: "0.725rem" }}
                    />
                  )}
                </Box>
              ))}
            </Box>
          </Box>
        </CardContent>
      </Card>

      <SIADetailModal
        open={!!siaModalItem}
        onClose={() => setSiaModalItem(null)}
        sia={siaModalItem}
      />

      {/* ── Sticky action bar ── */}
      <Box
        sx={{
          position: "sticky",
          bottom: 0,
          left: 0,
          right: 0,
          zIndex: 10,
          mb: 0,
          px: 2,
          py: 1.5,
          bgcolor: "background.paper",
          borderTop: `0.09375rem solid ${BORDER}`,
          boxShadow: "0 -0.25rem 1rem rgba(124,58,237,0.08)",
          display: "flex",
          alignItems: "center",
          justifyContent: "flex-end",
          gap: 1.5,
        }}
      >
        {/* Save Details — visible & enabled only when there are unsaved changes */}
        <Button
          variant="outlined"
          disabled={!isDirty || isSaving}
          onClick={handleSaveDetails}
          sx={{
            borderRadius: "0.5rem",
            px: 3,
            py: 1,
            fontSize: "0.9125rem",
            fontWeight: 700,
            textTransform: "none",
            borderColor: isDirty ? "#7c3aed" : BORDER,
            color: isDirty ? "#7c3aed" : MUTED,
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
            {isSaving ? "Saving…" : "Save Details"}
          </Box>
        </Button>

        <Button
          variant="contained"
          disabled={isDirty}
          onClick={handleRunIdeas}
          sx={{
            backgroundColor: "#7c3aed",
            "&:hover": { backgroundColor: "#6b2bda" },
            "&.Mui-disabled": {
              backgroundColor: "#c4b5fd",
              color: "#fff",
              boxShadow: "none",
            },
            borderRadius: "0.5rem",
            px: 3,
            py: 1,
            fontSize: "0.9125rem",
            fontWeight: 700,
            textTransform: "none",
            boxShadow: isDirty ? "none" : "0 0.125rem 0.75rem rgba(124,58,237,0.35)",
            transition: "all 0.2s",
          }}
        >
          <Box display="flex" alignItems="center" gap={1}>
            <PlayArrowOutlinedIcon sx={{ fontSize: "1.225rem" }} />
            Generate Test Ideas
          </Box>
        </Button>
      </Box>
    </Box>
  );
};

export default TestIdeasInput;
