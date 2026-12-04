import React, { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Circle,
  CircleCheck,
  Download,
  Eye,
  FileText,
  LoaderCircle,
  MessageCircle,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  ScanSearch,
  Send,
  SkipForward,
  Upload,
  Workflow,
  X,
} from "lucide-react";
import { getPlatformDetails } from "../../S2D/s2dService";
import {
  BASE_URL,
  createCliRunChatSession,
  downloadAllCliReports,
  downloadCliReport,
  getCliAnalysisTraces,
  getCliChatE2eTracesAll,
  getCliFetchOptions,
  getCliReportDownloadPath,
  getCliReportFileName,
  getCliReportList,
  getCliReviewCurrent,
  getCliRunEvents,
  getCliRunStatus,
  postCliReviewDecision,
  streamCliRun,
  uploadCliIngestFile,
  invokeCliAdoQuery,
} from "../cliService";
import { showAlert } from "../../../../common/AlertMessage";
import ConfirmDialog from "../../../../common/ConfirmDialog";
import FilePreviewModal from "../../../../common/FilePreviewModal";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeSanitize from "rehype-sanitize";
import "./CliIngest.css";

const ICON_STROKE = 1.8;
const FILE_UPLOAD = "file_upload";
const AZURE_DEVOPS_TOOL = "azure_devops";
const PANEL_WIDTHS = { input: 25, trace: 35, output: 40 };
const ALLOWED_EXTENSIONS = [".xlsx", ".xls", ".csv"];

const REPORT_OPTIONS = [
  { key: "word", label: "Executive Report" },
  { key: "master", label: "Master Data" },
  { key: "defects", label: "Defects" },
  { key: "rca", label: "RCA Summary" },
];

function CliIcon({ icon: Icon, className = "", ...props }) {
  return (
    <Icon
      className={`cli-ingest-icon ${className}`.trim()}
      strokeWidth={ICON_STROKE}
      aria-hidden="true"
      {...props}
    />
  );
}

function formatStatusText(value) {
  if (value == null || value === "") return "—";
  const raw = String(value).replace(/_/g, " ").trim().toLowerCase();
  if (!raw) return "—";
  if (["complete", "completed", "success", "succeeded", "passed"].includes(raw)) {
    return "Completed";
  }
  if (
    ["running", "ingesting", "in progress", "processing", "queued", "pending"].includes(
      raw,
    )
  ) {
    return "Running";
  }
  if (["cancelled", "canceled"].includes(raw)) {
    return "Cancelled";
  }
  if (["failed", "error", "rejected"].includes(raw)) {
    return "Failed";
  }
  if (["idle", "ready"].includes(raw)) {
    return "Ready";
  }
  if (
    ["awaiting review", "awaiting_review", "review"].includes(
      raw.replace(/\s+/g, " "),
    ) ||
    raw === "awaiting_review"
  ) {
    return "Awaiting review";
  }
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

function statusPillTone(value) {
  const label = formatStatusText(value).toLowerCase();
  if (label === "completed") return "ok";
  if (label === "running") return "run";
  if (label === "awaiting review") return "run";
  if (label === "failed") return "err";
  if (label === "cancelled") return "cancel";
  if (label === "loading") return "run";
  return "";
}

const TERMINAL_LIFECYCLES = new Set([
  "COMPLETED",
  "PARTIAL",
  "FAILED",
  "NO_DATA",
  "CANCELLED",
  "CANCELED",
]);
const SUCCESS_LIFECYCLES = new Set(["COMPLETED", "PARTIAL"]);

function CliPanelLoading({ label = "Loading…" }) {
  return (
    <div
      className="cli-ingest-empty cli-ingest-panel-loading d-flex flex-column align-items-center justify-content-center gap-2"
      role="status"
      aria-live="polite"
    >
      <span className="cli-spin" aria-hidden="true">
        <CliIcon icon={LoaderCircle} size={22} />
      </span>
      <span className="cli-ingest-panel-loading-text">{label}</span>
    </div>
  );
}

function formatStepTitle(stepId, displayName) {
  const source = displayName || stepId || "";
  if (!source) return "—";
  if (displayName && !/_/.test(displayName)) return displayName;
  return String(source)
    .split("_")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

/** Bootstrap / accept events — not analysis stages; never show in the trace. */
function shouldOmitTraceStep(payload = {}) {
  const stepId = String(payload?.step_id || "").toLowerCase();
  if (stepId === "start_run") return true;
  const message = String(
    payload?.message || payload?.detail || payload?.error || "",
  )
    .trim()
    .toLowerCase();
  if (message === "run accepted") return true;
  if (message === "starting start run" || message === "completed start_run") {
    return true;
  }
  return false;
}

function resolveStepStatus(payload = {}) {
  const status = String(payload.status || payload.state || "").toUpperCase();
  const eventName = String(payload.event || "").toLowerCase();

  if (
    status === "FAILED" ||
    status === "CANCELLED" ||
    status === "ERROR" ||
    eventName.includes("failed") ||
    eventName.includes("error") ||
    payload.error
  ) {
    return "FAILED";
  }
  if (
    status === "COMPLETED" ||
    status === "SUCCESS" ||
    eventName === "stage_completed" ||
    eventName === "stage_approved"
  ) {
    return "COMPLETED";
  }
  if (status === "PENDING" || status === "QUEUED" || status === "NOT_STARTED") {
    return "PENDING";
  }
  if (
    status === "RUNNING" ||
    status === "IN_PROGRESS" ||
    status === "AWAITING_REVIEW" ||
    eventName === "stage_started" ||
    eventName === "stage_progress" ||
    eventName === "hitl_required"
  ) {
    return "RUNNING";
  }
  return "PENDING";
}

function normalizeLifecycle(value) {
  return String(value || "")
    .toUpperCase()
    .trim();
}

function lifecycleFromStatusPayload(status = {}) {
  return normalizeLifecycle(
    status.lifecycle_state ||
      status.overall_status ||
      status.status ||
      status.state,
  );
}

function isCancelledLifecycle(value) {
  const normalized = normalizeLifecycle(value);
  return normalized === "CANCELLED" || normalized === "CANCELED";
}

function settledStatusLabel(lifecycleState, viewRunStatus, hasErrors) {
  const fromLifecycle = formatStatusText(lifecycleState);
  if (fromLifecycle !== "—") return fromLifecycle;
  const fromView = formatStatusText(viewRunStatus);
  if (fromView !== "—") return fromView;
  return hasErrors ? "Failed" : "Completed";
}

function parseEventContext(context) {
  if (!context) return null;
  if (typeof context === "object") return context;
  try {
    return JSON.parse(context);
  } catch {
    return null;
  }
}

function resolveEventDetail(event = {}) {
  return event?.error || event?.detail || event?.message || "";
}

/** Only show steps that have real API data — skip empty PENDING placeholders. */
function hasTraceableEventContent(event = {}) {
  if (shouldOmitTraceStep(event)) return false;
  const status = resolveStepStatus(event);
  if (status === "PENDING") {
    return Boolean(resolveEventDetail(event));
  }
  return Boolean(event?.step_id || event?.display_name);
}

function mapEventToTraceStep(event) {
  const status = resolveStepStatus(event);
  const context = parseEventContext(event?.context);
  const detail = resolveEventDetail(event);

  return {
    id: event?.step_id || event?.display_name || String(Math.random()),
    title: formatStepTitle(event?.step_id, event?.display_name),
    detail,
    status,
    context,
  };
}

function extractArtifactUrlsFromEvents(events = [], runId) {
  const reportEvent = [...events]
    .reverse()
    .find((event) => event?.step_id === "report_generation");
  if (!reportEvent) return {};

  const context = parseEventContext(reportEvent?.context);
  const urls =
    context?.contract?.artifact_urls || context?.artifact_urls || null;
  if (urls && typeof urls === "object" && Object.keys(urls).length) {
    return { ...urls };
  }

  const filesGenerated =
    Number(context?.files_generated ?? context?.contract?.files_generated) || 0;
  if (
    resolveStepStatus(reportEvent) === "COMPLETED" &&
    filesGenerated > 0 &&
    runId
  ) {
    return buildDefaultArtifactUrls(runId);
  }

  return {};
}

function collectRunErrors(steps = []) {
  return steps
    .filter((step) => step.status === "FAILED" && step.detail)
    .map((step) => ({
      id: step.id,
      title: step.title,
      message: step.detail,
    }));
}

function isAzureDevOpsTool(value) {
  const key = String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
  return key === AZURE_DEVOPS_TOOL || key === "azuredevops" || key === "ado";
}

function isFileUploadSource(value) {
  const key = String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
  return (
    key === FILE_UPLOAD ||
    key === "file" ||
    key === "csv" ||
    key === "excel" ||
    key === "xlsx" ||
    key === "xls"
  );
}

function azureToolValue(platformMappings = []) {
  const match = platformMappings.find((item) => isAzureDevOpsTool(item?.value));
  return match?.value || AZURE_DEVOPS_TOOL;
}

function toolValueForInputSource(inputSource, platformMappings = []) {
  if (isAzureDevOpsTool(inputSource)) return azureToolValue(platformMappings);
  if (isFileUploadSource(inputSource)) return FILE_UPLOAD;
  const key = String(inputSource || "").trim().toLowerCase();
  if (!key) return "";
  const match = platformMappings.find(
    (item) => String(item?.value || "").trim().toLowerCase() === key,
  );
  return match?.value || "";
}

function toolDisplayLabel(toolValue, platformMappings) {
  if (toolValue === FILE_UPLOAD) return "File Upload";
  const match = platformMappings.find((m) => m.value === toolValue);
  return match?.value || toolValue || "—";
}

function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getFileExtension(name = "") {
  const idx = String(name).lastIndexOf(".");
  return idx >= 0 ? String(name).slice(idx).toLowerCase() : "";
}

function isAllowedIngestFile(file) {
  return ALLOWED_EXTENSIONS.includes(getFileExtension(file?.name));
}

function resolveSourceType(file) {
  return getFileExtension(file?.name).replace(".", "") || "csv";
}

function buildDefaultArtifactUrls(runId) {
  if (!runId) return {};
  return {
    word: getCliReportDownloadPath(runId, "word"),
    master: getCliReportDownloadPath(runId, "master"),
    defects: getCliReportDownloadPath(runId, "defects"),
    rca: getCliReportDownloadPath(runId, "rca"),
  };
}

function resolveLifecycleState(streamResponse, phase) {
  const candidates = [
    streamResponse?.parsedMessage?.data?.lifecycle_state,
    streamResponse?.parsedMessage?.lifecycle_state,
    streamResponse?.data?.lifecycle_state,
    streamResponse?.lifecycle_state,
  ];
  for (const value of candidates) {
    const normalized = normalizeLifecycle(value);
    if (normalized) return normalized;
  }
  if (phase === "done") return "COMPLETED";
  if (phase === "failed") return "FAILED";
  if (phase === "awaiting_review") return "AWAITING_REVIEW";
  if (phase === "running") return "RUNNING";
  return "";
}

function isChatLifecycle(lifecycle) {
  return SUCCESS_LIFECYCLES.has(normalizeLifecycle(lifecycle));
}

function isTerminalLifecycle(lifecycle) {
  return TERMINAL_LIFECYCLES.has(normalizeLifecycle(lifecycle));
}

function exceptionRowsFromPending(pending) {
  const rows = pending?.exceptions;
  return Array.isArray(rows) ? rows : [];
}

/** Column order follows the first row, then any new keys from later rows. */
function exceptionColumnKeys(rows) {
  const keys = [];
  const seen = new Set();
  for (const row of rows) {
    if (!row || typeof row !== "object" || Array.isArray(row)) continue;
    for (const key of Object.keys(row)) {
      if (key === "remarks" || seen.has(key)) continue;
      seen.add(key);
      keys.push(key);
    }
  }
  return keys;
}

const COLUMN_ACRONYMS = new Set([
  "id",
  "rca",
  "odc",
  "api",
  "url",
  "ui",
  "qa",
  "kpi",
]);

function formatExceptionColumnLabel(key, field) {
  const provided = field?.label;
  if (provided != null && String(provided).trim()) return String(provided).trim();
  return String(key || "")
    .replace(/[_-]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => {
      const lower = part.toLowerCase();
      if (COLUMN_ACRONYMS.has(lower)) return lower.toUpperCase();
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(" ");
}

function isWideExceptionColumn(key) {
  return /summary|description|reason|detail|message|comment/i.test(String(key || ""));
}

function formatExceptionCell(value) {
  if (value == null || value === "") return "";
  if (typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch {
      return "";
    }
  }
  return String(value);
}

function seedExceptionRemarks(rows) {
  return rows.map((row) => {
    if (!row || typeof row !== "object" || Array.isArray(row)) return "";
    if (row.remarks == null) return "";
    return String(row.remarks);
  });
}

function editableFieldsFromPending(pending) {
  const fields = pending?.editable_fields;
  return Array.isArray(fields) ? fields : [];
}

function editableFieldMap(fields) {
  const map = new Map();
  for (const field of fields) {
    if (!field || typeof field !== "object") continue;
    const valueKey = field.value_key || field.key;
    if (!valueKey || map.has(String(valueKey))) continue;
    map.set(String(valueKey), field);
  }
  return map;
}

function normalizeFieldOption(item) {
  if (item == null || item === "") return null;
  if (
    typeof item === "string" ||
    typeof item === "number" ||
    typeof item === "boolean"
  ) {
    const value = String(item);
    return { value, label: value };
  }
  if (typeof item !== "object" || Array.isArray(item)) return null;
  const rawValue =
    item.value ?? item.id ?? item.key ?? item.code ?? item.name ?? item.label;
  if (rawValue == null || typeof rawValue === "object") return null;
  const rawLabel =
    item.label ?? item.name ?? item.display ?? item.value ?? item.id ?? rawValue;
  return { value: String(rawValue), label: String(rawLabel) };
}

function optionsFromList(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const options = [];
  for (const item of raw) {
    const option = normalizeFieldOption(item);
    if (!option || seen.has(option.value)) continue;
    seen.add(option.value);
    options.push(option);
  }
  return options;
}

const EDITABLE_OPTION_KEYS = [
  "options",
  "option_values",
  "option_list",
  "choices",
  "values",
  "allowed_values",
  "allowed_options",
  "dropdown_values",
  "dropdown",
  "enum",
  "items",
  "select_options",
];

function firstOptionList(source) {
  if (!source || typeof source !== "object") return [];
  for (const key of EDITABLE_OPTION_KEYS) {
    const options = optionsFromList(source[key]);
    if (options.length) return options;
  }
  return [];
}

function optionsFromDict(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return [];
  const entries = Object.entries(raw);
  if (!entries.length) return [];
  if (
    !entries.every(
      ([, value]) =>
        value == null ||
        ["string", "number", "boolean"].includes(typeof value),
    )
  ) {
    return [];
  }
  return entries
    .filter(([, value]) => value != null && value !== "")
    .map(([key, value]) => ({ value: String(key), label: String(value) }));
}

function editableFieldOptions(field) {
  if (!field || typeof field !== "object") return [];
  const direct = firstOptionList(field);
  if (direct.length) return direct;
  for (const [key, value] of Object.entries(field)) {
    if (key === "key" || key === "value_key" || key === "label") continue;
    const fromList = optionsFromList(value);
    if (fromList.length) return fromList;
    const fromDict = optionsFromDict(value);
    if (fromDict.length) return fromDict;
    if (!value || typeof value !== "object" || Array.isArray(value)) continue;
    const nestedList = firstOptionList(value);
    if (nestedList.length) return nestedList;
    for (const nestedValue of Object.values(value)) {
      const nestedOptions = optionsFromList(nestedValue);
      if (nestedOptions.length) return nestedOptions;
      const nestedDict = optionsFromDict(nestedValue);
      if (nestedDict.length) return nestedDict;
    }
  }
  return [];
}

function isSelectControl(field) {
  const control = String(field?.control || "select").toLowerCase();
  return control === "select" || control === "dropdown" || control === "enum";
}

function cellText(value) {
  return value == null ? "" : String(value);
}

function patchKeyForField(field, valueKey) {
  const key = field?.key;
  if (key != null && key !== "") return String(key);
  return String(valueKey);
}

function buildDefectsPatch(rows, edits, fields = []) {
  const fieldList = (Array.isArray(fields) ? fields : [])
    .map((field) => {
      const valueKey = String(field?.value_key || field?.key || "");
      if (!valueKey) return null;
      return { valueKey, patchKey: patchKeyForField(field, valueKey) };
    })
    .filter(Boolean);
  const defects = [];

  (Array.isArray(rows) ? rows : []).forEach((row, index) => {
    if (!row || typeof row !== "object" || Array.isArray(row)) return;
    const rowEdits = edits?.[index] || edits?.[String(index)];
    if (!rowEdits || typeof rowEdits !== "object" || !Object.keys(rowEdits).length) {
      return;
    }

    const defectId = row.defect_id ?? row.id ?? row.key;
    const entry = {};
    if (defectId != null && defectId !== "") {
      entry.id = defectId;
      entry.defect_id = defectId;
    }

    const written = new Set();
    for (const field of fieldList) {
      if (!Object.prototype.hasOwnProperty.call(rowEdits, field.valueKey)) continue;
      entry[field.patchKey] = rowEdits[field.valueKey];
      written.add(field.valueKey);
      written.add(field.patchKey);
    }
    for (const [valueKey, value] of Object.entries(rowEdits)) {
      if (written.has(valueKey)) continue;
      entry[valueKey] = value;
    }
    defects.push(entry);
  });

  if (!defects.length) return null;
  return { defects };
}

function withLifecyclePayload(prev, lifecycle) {
  const normalized = normalizeLifecycle(lifecycle);
  if (!normalized) return prev || null;
  return {
    ...(prev || {}),
    parsedMessage: {
      ...((prev && prev.parsedMessage) || {}),
      data: {
        ...((prev && prev.parsedMessage && prev.parsedMessage.data) || {}),
        lifecycle_state: normalized,
      },
    },
  };
}

function createLocalMessageId(prefix = "msg") {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function assistantActivityLabel(message) {
  if (!message) return "";
  if (message.status === "error") return message.error || "Chat error";
  if (message.status === "thinking") {
    return message.thinkingStep || "Thinking…";
  }
  if (message.status === "streaming" && !message.content) {
    return message.thinkingStep || "Generating answer…";
  }
  return "";
}

function formatTraceElapsed(startedAt) {
  if (!startedAt) return "";
  const seconds = Math.max(0, (Date.now() - startedAt) / 1000);
  return `+${seconds.toFixed(1)}s`;
}

function traceStepLabel(evt) {
  if (!evt?.event) return "STEP";
  return String(evt.event).replace(/\s+/g, "_").toUpperCase();
}

function resolveTraceDetail(payload = {}) {
  const value =
    payload.detail ??
    payload.step ??
    payload.message ??
    payload.description ??
    "";
  if (value == null) return "";
  return String(value).trim();
}

function traceStepDetail(evt) {
  return resolveTraceDetail(evt);
}

function isReasoningTracePayload(payload) {
  return String(payload?.type || "").toLowerCase() === "reasoning_trace";
}

function getE2eEventType(event) {
  return String(
    event?.event_type || event?.event_data?.type || event?.type || "",
  ).toLowerCase();
}

function getE2eEventPayload(event) {
  return event?.event_data && typeof event.event_data === "object"
    ? event.event_data
    : event || {};
}

function formatElapsedFromStart(startTs, createdAt) {
  if (!startTs || !createdAt) return "";
  const ts = new Date(createdAt).getTime();
  if (!Number.isFinite(ts)) return "";
  return `+${Math.max(0, (ts - startTs) / 1000).toFixed(1)}s`;
}


function buildChatMessagesFromE2eEvents(events = []) {
  if (!Array.isArray(events) || !events.length) return [];

  // Guard against duplicate event rows from the API or merge bugs.
  const seenEventIds = new Set();
  const uniqueEvents = [];
  for (const event of events) {
    const key =
      event?.event_id ||
      `${event?.message_id || ""}:${getE2eEventType(event)}:${event?.created_at || ""}:${JSON.stringify(getE2eEventPayload(event))}`;
    if (seenEventIds.has(key)) continue;
    seenEventIds.add(key);
    uniqueEvents.push(event);
  }

  const groups = new Map();
  for (const event of uniqueEvents) {
    const payload = getE2eEventPayload(event);
    const messageId =
      event?.message_id || payload?.message_id || "unknown-message";
    if (!groups.has(messageId)) groups.set(messageId, []);
    groups.get(messageId).push(event);
  }

  const messages = [];
  const orderedGroups = [...groups.entries()].sort((a, b) => {
    const aTs = Math.min(
      ...a[1].map((event) => new Date(event?.created_at || 0).getTime()),
    );
    const bTs = Math.min(
      ...b[1].map((event) => new Date(event?.created_at || 0).getTime()),
    );
    return aTs - bTs;
  });

  for (const [messageId, groupEvents] of orderedGroups) {
    const sorted = [...groupEvents].sort((a, b) => {
      const aTs = new Date(a?.created_at || 0).getTime();
      const bTs = new Date(b?.created_at || 0).getTime();
      return aTs - bTs;
    });
    const startTs = new Date(sorted[0]?.created_at || 0).getTime();

    let userContent = "";
    let assistantContent = "";
    const activity = [];

    for (const event of sorted) {
      const type = getE2eEventType(event);
      const payload = getE2eEventPayload(event);
      const elapsed = formatElapsedFromStart(startTs, event?.created_at);

      if (
        type === "user" ||
        type === "user_message" ||
        type === "query" ||
        type === "prompt" ||
        type === "nlp_query" ||
        type === "human"
      ) {
        userContent =
          payload.content ||
          payload.query ||
          payload.nlp_query ||
          payload.prompt ||
          payload.message ||
          userContent;
        continue;
      }

      if (type === "reasoning_trace") {
        const eventName = payload.event || "";
        if (!eventName) continue;
        activity.push({
          type: "reasoning_trace",
          event: eventName,
          detail: resolveTraceDetail(payload),
          time: elapsed,
        });
        continue;
      }

      if (type === "chunk") {
        assistantContent += payload.content ?? payload.chunk ?? "";
      }
    }

    if (userContent) {
      messages.push({
        id: `user-${messageId}`,
        role: "user",
        content: String(userContent),
        status: "done",
      });
    }

    if (assistantContent || activity.length) {
      messages.push({
        id: `assistant-${messageId}`,
        role: "assistant",
        content: assistantContent,
        status: "done",
        messageId,
        activity,
        thinkingStep: "",
        traceOpen: false,
        traceLoaded: true,
      });
    }
  }

  return messages;
}

function CliReasoningTrace({
  trace = [],
  open = true,
  liveStatus = "",
  isLive = false,
  onToggle,
}) {
  if (!trace.length && !isLive) return null;

  return (
    <div className="cli-ingest-reasoning-trace">
      <button
        type="button"
        className="cli-ingest-reasoning-trace-toggle"
        onClick={onToggle}
        aria-expanded={open}
      >
        <span className="cli-ingest-reasoning-trace-toggle-left">
          <CliIcon icon={Eye} className="cli-ingest-reasoning-trace-eye" />
          <span className="cli-ingest-reasoning-trace-title">
            Reasoning trace
          </span>
          <span className="cli-ingest-reasoning-trace-count">
            {trace.length ? `${trace.length} steps` : isLive ? "Live" : "0 steps"}
          </span>
          {isLive && liveStatus ? (
            <span className="cli-ingest-reasoning-trace-live">{liveStatus}</span>
          ) : null}
        </span>
        <CliIcon
          icon={ChevronDown}
          className={`cli-ingest-reasoning-trace-caret ${open ? "is-open" : ""}`}
        />
      </button>

      {open ? (
        <div className="cli-ingest-reasoning-trace-body">
          {trace.length === 0 ? (
            <div className="cli-ingest-reasoning-trace-empty">
              {liveStatus || "Collecting reasoning steps…"}
            </div>
          ) : (
            <div className="cli-ingest-reasoning-trace-timeline">
              <ol className="cli-ingest-reasoning-trace-list">
                {trace.map((evt, index) => (
                  <li
                    key={`${traceStepLabel(evt)}-${index}`}
                    className="cli-ingest-reasoning-trace-step"
                  >
                    <div className="cli-ingest-reasoning-trace-rail" aria-hidden="true">
                      <span className="cli-ingest-reasoning-trace-dot" />
                    </div>
                    <div className="cli-ingest-reasoning-trace-content">
                      <div className="cli-ingest-reasoning-trace-step-top">
                        <span className="cli-ingest-reasoning-trace-badge">
                          {traceStepLabel(evt)}
                        </span>
                        {evt.time ? (
                          <span className="cli-ingest-reasoning-trace-time">
                            {evt.time}
                          </span>
                        ) : null}
                      </div>
                      {traceStepDetail(evt) ? (
                        <p className="cli-ingest-reasoning-trace-detail">
                          {traceStepDetail(evt)}
                        </p>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}

export default function CliIngestPanel({
  onBack,
  viewRunId,
  viewRunStatus = "",
  viewInputSource = "",
  viewQueryUrl = "",
  liveStream = false,
}) {
  const isViewMode = Boolean(viewRunId);
  const [platformMappings, setPlatformMappings] = useState([]);
  const [selectedTool, setSelectedTool] = useState(
    () => toolValueForInputSource(viewInputSource) || FILE_UPLOAD,
  );
  const [adoQueryUrl, setAdoQueryUrl] = useState(viewQueryUrl || "");
  const [file, setFile] = useState(null);
  const [hot, setHot] = useState(false);

  // idle | running | awaiting_review | done | failed
  const [phase, setPhase] = useState("idle");
  const [open, setOpen] = useState({
    input: true,
    trace: false,
    output: false,
  });
  const [traceSteps, setTraceSteps] = useState([]);
  const [traceStatus, setTraceStatus] = useState("Ready");
  const [runId, setRunId] = useState("");
  const [streamResponse, setStreamResponse] = useState(null);
  const [artifactUrls, setArtifactUrls] = useState({});
  const [runErrors, setRunErrors] = useState([]);
  const [pendingReview, setPendingReview] = useState(null);
  const [exceptionRemarks, setExceptionRemarks] = useState([]);
  const [exceptionEdits, setExceptionEdits] = useState({});
  const exceptionEditsRef = useRef({});
  const [reviewBusy, setReviewBusy] = useState(false);
  const [stopWorkflowOpen, setStopWorkflowOpen] = useState(false);
  const [downloadingKey, setDownloadingKey] = useState("");
  const [preview, setPreview] = useState({
    open: false,
    url: "",
    fileName: "",
    fetchOptions: undefined,
  });
  const [outputTab, setOutputTab] = useState("reports"); // reports | chat
  const [chatDraft, setChatDraft] = useState("");
  const [chatMessages, setChatMessages] = useState([]);
  const [chatBusy, setChatBusy] = useState(false);
  const [chatError, setChatError] = useState("");
  const [chatHistoryReady, setChatHistoryReady] = useState(false);
  const [viewRunReady, setViewRunReady] = useState(!viewRunId);
  const chatInputRef = useRef(null);
  const chatThreadRef = useRef(null);
  const chatSessionRef = useRef(null);
  const chatAssistantIdRef = useRef(null);
  const chatTurnStartedAtRef = useRef(null);
  const chatHistoryLoadedForRunRef = useRef("");
  const traceBodyRef = useRef(null);
  const resumeAfterReviewRef = useRef(null);
  const streamLoopActiveRef = useRef(false);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const details = await getPlatformDetails();
        if (cancelled) return;
        setPlatformMappings(details?.platformMappings || []);
      } catch {
        if (cancelled) return;
        setPlatformMappings([]);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!isViewMode) return;
    const nextTool = toolValueForInputSource(viewInputSource, platformMappings);
    if (nextTool) setSelectedTool(nextTool);
    if (isAzureDevOpsTool(viewInputSource) || isAzureDevOpsTool(nextTool)) {
      if (viewQueryUrl) setAdoQueryUrl(viewQueryUrl);
      return;
    }
    setAdoQueryUrl("");
  }, [isViewMode, viewInputSource, viewQueryUrl, platformMappings]);

  useEffect(() => {
    if (!viewRunId) {
      setViewRunReady(true);
      return undefined;
    }

    let cancelled = false;
    const controller = new AbortController();
    const streamedErrors = [];

    (async () => {
      setViewRunReady(false);
      setPhase("running");
      setTraceSteps([]);
      setTraceStatus("Loading");
      setRunId(viewRunId);
      setStreamResponse(null);
      setArtifactUrls({});
      setRunErrors([]);
      setPendingReview(null);
      setExceptionRemarks([]);
      exceptionEditsRef.current = {};
      setExceptionEdits({});
      setOpen({ input: true, trace: true, output: true });

      try {
        let events = [];
        try {
          const data = await getCliRunEvents(viewRunId);
          if (cancelled) return;
          events = Array.isArray(data?.events) ? data.events : [];
        } catch (eventsError) {
          if (!liveStream) throw eventsError;
          console.error("Failed to load run events:", eventsError);
        }
        if (cancelled) return;

        const steps = events
          .filter(hasTraceableEventContent)
          .map(mapEventToTraceStep);
        const urls = extractArtifactUrlsFromEvents(events, viewRunId);
        const errors = collectRunErrors(steps);

        setTraceSteps(steps);
        setArtifactUrls(urls);
        setRunErrors(errors);
        streamedErrors.push(...errors);

        const hasFailed = errors.length > 0;
        const hasReportFiles = Object.keys(urls).length > 0;
        const shouldStream = Boolean(liveStream);

        if (shouldStream) {
          setTraceStatus("Running");
          setPhase("running");
          setOpen({
            input: true,
            trace: true,
            output: hasReportFiles || hasFailed,
          });
          setViewRunReady(true);

          await runSegmentLoop(viewRunId, {
            signal: controller.signal,
            streamedErrors,
            isCancelled: () => cancelled,
          });
          return;
        }

        // Historical run: show the same completed, failed, or cancelled status as the landing page.
        let lifecycle = normalizeLifecycle(viewRunStatus);
        const landingLabel = formatStatusText(lifecycle);
        const landingIsTerminal = ["Completed", "Failed", "Cancelled"].includes(
          landingLabel,
        );
        if (!landingIsTerminal) {
          try {
            const statusPayload = await getCliRunStatus(viewRunId);
            if (cancelled) return;
            const fromApi = lifecycleFromStatusPayload(statusPayload);
            if (fromApi) lifecycle = fromApi;
          } catch (statusError) {
            console.error("Failed to load run status:", statusError);
          }
        }
        if (cancelled) return;
        if (!lifecycle) {
          lifecycle =
            hasFailed && hasReportFiles
              ? "PARTIAL"
              : hasFailed
                ? "FAILED"
                : "COMPLETED";
        }
        const settledLabel = formatStatusText(lifecycle);
        const succeeded = SUCCESS_LIFECYCLES.has(lifecycle);
        setTraceStatus(settledLabel === "—" ? (hasFailed ? "Failed" : "Completed") : settledLabel);
        setPhase(succeeded ? "done" : "failed");
        setStreamResponse({
          parsedMessage: {
            data: {
              lifecycle_state: lifecycle,
            },
          },
        });
        setOpen({
          input: true,
          trace: true,
          output: true,
        });
        setViewRunReady(true);
      } catch (error) {
        if (cancelled || error?.name === "AbortError") return;
        showAlert(error?.message || "Failed to load run events");
        setTraceStatus("Failed");
        setPhase("failed");
        setRunErrors([
          {
            id: "load_events",
            title: "Load run events",
            message: error?.message || "Failed to load run events",
          },
        ]);
        setOpen({ input: true, trace: true, output: true });
        setViewRunReady(true);
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
      if (resumeAfterReviewRef.current) {
        resumeAfterReviewRef.current();
        resumeAfterReviewRef.current = null;
      }
    };
  }, [viewRunId, viewRunStatus, liveStream]);

  useEffect(() => {
    if (phase !== "running" && phase !== "awaiting_review") return;
    if (!traceBodyRef.current) return;
    traceBodyRef.current.scrollTop = traceBodyRef.current.scrollHeight;
  }, [traceSteps, phase, traceStatus, pendingReview]);

  useEffect(() => {
    return () => {
      chatSessionRef.current?.close?.();
      chatSessionRef.current = null;
    };
  }, []);

  useEffect(() => {
    chatSessionRef.current?.close?.();
    chatSessionRef.current = null;
    chatAssistantIdRef.current = null;
    chatTurnStartedAtRef.current = null;
    chatHistoryLoadedForRunRef.current = "";
    setChatMessages([]);
    setChatDraft("");
    setChatBusy(false);
    setChatError("");
    setChatHistoryReady(false);
    setOutputTab("reports");
  }, [runId]);

  const chatScrollSignature = chatMessages
    .map(
      (message) =>
        [
          message.id,
          message.status,
          message.content?.length || 0,
          message.activity?.length || 0,
          message.thinkingStep || "",
          message.error || "",
          message.warning || "",
        ].join(":"),
    )
    .join("|");

  useEffect(() => {
    if (!chatThreadRef.current) return;
    chatThreadRef.current.scrollTop = chatThreadRef.current.scrollHeight;
  }, [chatScrollSignature, outputTab]);

  const lifecycleState = resolveLifecycleState(streamResponse, phase);
  const reportsEnabled = Boolean(runId) && isChatLifecycle(lifecycleState);
  const chatEnabled = reportsEnabled;

  useEffect(() => {
    if (!chatEnabled && outputTab === "chat") {
      setOutputTab("reports");
    }
  }, [chatEnabled, outputTab]);

  useEffect(() => {
    if (!runId || !chatEnabled) return undefined;
    if (chatHistoryLoadedForRunRef.current === runId) {
      setChatHistoryReady(true);
      return undefined;
    }

    let cancelled = false;
    setChatHistoryReady(false);

    (async () => {
      try {
        const events = await getCliChatE2eTracesAll(runId);
        if (cancelled) return;
        const history = buildChatMessagesFromE2eEvents(events);
        chatHistoryLoadedForRunRef.current = runId;
        setChatMessages((prev) => {
          const hasLivePending = prev.some(
            (message) =>
              message.role === "assistant" &&
              (message.status === "thinking" || message.status === "streaming"),
          );
          if (hasLivePending) return prev;
          return history;
        });
      } catch (error) {
        if (!cancelled) {
          console.error("Failed to load chat history:", error);
          chatHistoryLoadedForRunRef.current = runId;
        }
      } finally {
        if (!cancelled) setChatHistoryReady(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [runId, chatEnabled]);

  useEffect(() => {
    if (outputTab === "chat" && chatEnabled) {
      chatInputRef.current?.focus();
    }
  }, [outputTab, chatEnabled]);

  const resetFileInput = () => {
    const input = document.getElementById("cli-ingest-file-input");
    if (input) input.value = "";
  };

  const handleToolChange = (value) => {
    setSelectedTool(value);
    if (value !== FILE_UPLOAD) {
      setFile(null);
      setHot(false);
      resetFileInput();
    }
    if (!isAzureDevOpsTool(value)) {
      setAdoQueryUrl("");
    }
  };

  const onFiles = (list) => {
    const next = list?.[0] || null;
    if (!next) {
      setFile(null);
      return;
    }
    if (!isAllowedIngestFile(next)) {
      showAlert("Only .xlsx, .xls, or .csv files are allowed");
      resetFileInput();
      return;
    }
    setFile(next);
  };

  const clearFile = (e) => {
    e?.stopPropagation?.();
    e?.preventDefault?.();
    if (phase !== "idle") return;
    setFile(null);
    setHot(false);
    resetFileInput();
  };

  const togglePanel = (key) => {
    setOpen((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      if (!next.input && !next.trace && !next.output) {
        next[key] = true;
      }
      return next;
    });
  };

  const upsertTraceStep = (payload) => {
    const eventName = String(payload?.event || "").toLowerCase();

    // Agent/tool activity is noisy for the stage cards — skip those lines.
    if (eventName === "agent_activity" || eventName === "reasoning_trace") {
      return;
    }

    if (!payload?.step_id || shouldOmitTraceStep(payload)) return;

    const status = resolveStepStatus(payload);
    const title = formatStepTitle(payload.step_id, payload.display_name);
    const incomingDetail = payload.error || payload.message || "";

    setTraceSteps((prev) => {
      const idx = prev.findIndex((step) => step.id === payload.step_id);
      const detail =
        incomingDetail || (idx === -1 ? "" : prev[idx].detail || "");
      const nextStep = {
        id: payload.step_id,
        title,
        detail,
        status,
      };

      if (idx === -1) return [...prev, nextStep];

      const copy = [...prev];
      copy[idx] = {
        ...copy[idx],
        ...nextStep,
        title: payload.display_name || copy[idx].title || title,
      };
      return copy;
    });

    if (status === "FAILED" && incomingDetail) {
      setRunErrors((prev) => {
        if (
          prev.some(
            (item) =>
              item.id === payload.step_id && item.message === incomingDetail,
          )
        ) {
          return prev;
        }
        return [
          ...prev,
          { id: payload.step_id, title, message: incomingDetail },
        ];
      });
    }
  };

  const enableReportsForRun = async (activeRunId) => {
    if (!activeRunId) return;
    setArtifactUrls((prev) =>
      Object.keys(prev || {}).length
        ? prev
        : buildDefaultArtifactUrls(activeRunId),
    );
    try {
      const list = await getCliReportList(activeRunId);
      const reports =
        list?.reports || list?.available || list?.kinds || list?.items || null;
      if (Array.isArray(reports) && reports.length) {
        const urls = {};
        for (const item of reports) {
          const kind = String(
            item?.kind || item?.type || item?.id || item || "",
          ).toLowerCase();
          if (REPORT_OPTIONS.some((opt) => opt.key === kind)) {
            urls[kind] = getCliReportDownloadPath(activeRunId, kind);
          }
        }
        if (Object.keys(urls).length) {
          setArtifactUrls((prev) => ({ ...prev, ...urls }));
        }
      } else {
        setArtifactUrls((prev) =>
          Object.keys(prev || {}).length
            ? prev
            : buildDefaultArtifactUrls(activeRunId),
        );
      }
    } catch {
      setArtifactUrls((prev) =>
        Object.keys(prev || {}).length
          ? prev
          : buildDefaultArtifactUrls(activeRunId),
      );
    }
    setOpen((prev) => ({ ...prev, output: true }));
  };

  const finishIngestion = async (
    errors = [],
    completePayload = null,
    lifecycleOverride = "",
    activeRunId = "",
  ) => {
    const lifecycle =
      normalizeLifecycle(lifecycleOverride) ||
      resolveLifecycleState(completePayload, "") ||
      (errors.length ? "FAILED" : "COMPLETED");
    const success = SUCCESS_LIFECYCLES.has(lifecycle);
    const cancelledRun = isCancelledLifecycle(lifecycle);
    const failed = isTerminalLifecycle(lifecycle) && !success;
    const reportRunId = activeRunId || runId;

    setRunErrors(errors);
    setPendingReview(null);
    setExceptionRemarks([]);
    exceptionEditsRef.current = {};
    setExceptionEdits({});
    setTraceStatus(
      cancelledRun ? "Cancelled" : failed ? "Failed" : success ? "Completed" : "Failed",
    );
    setPhase(failed ? "failed" : success ? "done" : "failed");
    setOpen((prev) => ({ ...prev, trace: true, output: true }));
    setStreamResponse((prev) =>
      withLifecyclePayload(completePayload || prev, lifecycle),
    );

    if (success && reportRunId) {
      await enableReportsForRun(reportRunId);
    }
  };

  const waitForReviewDecision = () =>
    new Promise((resolve) => {
      resumeAfterReviewRef.current = resolve;
    });

  const syncLifecycleOnce = async (activeRunId, { isCancelled } = {}) => {
    if (!activeRunId) return { kind: "unknown" };

    let status = {};
    try {
      status = await getCliRunStatus(activeRunId);
    } catch (error) {
      if (isCancelled?.()) return { kind: "cancelled" };
      console.error("Failed to load run status:", error);
      return { kind: "unknown", error };
    }
    if (isCancelled?.()) return { kind: "cancelled" };

    try {
      await getCliAnalysisTraces(activeRunId);
    } catch (error) {
      console.error("Failed to load analysis traces:", error);
    }
    if (isCancelled?.()) return { kind: "cancelled" };

    const lifecycle = lifecycleFromStatusPayload(status);
    if (lifecycle) {
      setStreamResponse((prev) => withLifecyclePayload(prev, lifecycle));
    }

    if (lifecycle === "AWAITING_REVIEW" || status?.pending_review) {
      let pending =
        status?.pending_review ||
        status?.pendingReview ||
        null;
      try {
        const reviewData = await getCliReviewCurrent(activeRunId);
        if (isCancelled?.()) return { kind: "cancelled" };
        pending = reviewData?.pending ?? pending;
      } catch (error) {
        if (isCancelled?.()) return { kind: "cancelled" };
        console.error("Failed to load review:", error);
      }

      if (pending) {
        setPendingReview(pending);
        setExceptionRemarks(
          seedExceptionRemarks(exceptionRowsFromPending(pending)),
        );
        exceptionEditsRef.current = {};
        setExceptionEdits({});
        setPhase("awaiting_review");
        setTraceStatus("Awaiting review");
        setOpen((prev) => ({ ...prev, trace: true }));
        if (pending.stage) {
          const stageId = String(pending.stage);
          setTraceSteps((prev) => {
            if (
              prev.some(
                (step) =>
                  step.id === stageId ||
                  String(step.id).toLowerCase() === stageId.toLowerCase(),
              )
            ) {
              return prev.map((step) =>
                step.id === stageId ||
                String(step.id).toLowerCase() === stageId.toLowerCase()
                  ? {
                      ...step,
                      status:
                        step.status === "COMPLETED" ? step.status : "RUNNING",
                      detail:
                        step.detail ||
                        pending.summary ||
                        pending.reason ||
                        step.detail,
                    }
                  : step,
              );
            }
            return [
              ...prev,
              {
                id: stageId,
                title: formatStepTitle(stageId),
                detail: pending.summary || pending.reason || "",
                status: "RUNNING",
                lines: [],
              },
            ];
          });
        }
        return { kind: "awaiting_review", status, pending, lifecycle };
      }
    }

    if (SUCCESS_LIFECYCLES.has(lifecycle)) {
      return { kind: "done", status, lifecycle };
    }
    if (isTerminalLifecycle(lifecycle)) {
      return { kind: "failed", status, lifecycle };
    }
    return { kind: "running", status, lifecycle };
  };

  const handleProgressPayload = (payload, streamedErrors) => {
    upsertTraceStep(payload);
    setTraceStatus("Running");

    const status = resolveStepStatus(payload);
    const detail = payload?.error || payload?.message;
    if (status === "FAILED" && detail) {
      const entry = {
        id: payload.step_id || `error-${streamedErrors.length + 1}`,
        title: formatStepTitle(payload.step_id, payload.display_name),
        message: String(detail),
      };
      if (
        !streamedErrors.some(
          (item) => item.id === entry.id && item.message === entry.message,
        )
      ) {
        streamedErrors.push(entry);
        setRunErrors([...streamedErrors]);
      }
    }

    const urls = payload?.contract?.artifact_urls;
    if (urls && typeof urls === "object" && Object.keys(urls).length) {
      setArtifactUrls((prev) => ({ ...prev, ...urls }));
      setOpen((prev) => ({ ...prev, output: true }));
    }
  };

  const runSegmentLoop = async (
    activeRunId,
    { signal, streamedErrors = [], isCancelled } = {},
  ) => {
    if (!activeRunId || streamLoopActiveRef.current) return;
    streamLoopActiveRef.current = true;

    try {
      // One-shot status + traces when opening a live run (before first stream).
      let gate = await syncLifecycleOnce(activeRunId, { isCancelled });
      if (isCancelled?.()) return;

      if (gate.kind === "done") {
        await finishIngestion(streamedErrors, null, gate.lifecycle, activeRunId);
        return;
      }
      if (gate.kind === "failed") {
        await finishIngestion(
          streamedErrors.length
            ? streamedErrors
            : [
                {
                  id: "run",
                  title: "Run",
                  message: gate.status?.error || "Run failed",
                },
              ],
          null,
          gate.lifecycle || "FAILED",
          activeRunId,
        );
        return;
      }

      while (!isCancelled?.()) {
        if (gate.kind === "awaiting_review") {
          await waitForReviewDecision();
          if (isCancelled?.()) return;
          setPendingReview(null);
          setExceptionRemarks([]);
          exceptionEditsRef.current = {};
          setExceptionEdits({});
          setPhase("running");
          setTraceStatus("Running");
        }

        let gotResponse = false;
        let hitlRequired = false;
        let completePayload = null;

        setPhase("running");
        setTraceStatus("Running");

        try {
          await streamCliRun(activeRunId, {
            signal,
            onProgress: (payload) => {
              if (isCancelled?.()) return;
              if (
                String(payload?.event || "").toLowerCase() === "hitl_required"
              ) {
                hitlRequired = true;
              }
              handleProgressPayload(payload, streamedErrors);
            },
            onComplete: (payload) => {
              if (isCancelled?.()) return;
              gotResponse = true;
              completePayload = payload;
              setStreamResponse(payload);
            },
          });
        } catch (streamError) {
          if (isCancelled?.() || streamError?.name === "AbortError") return;
          throw streamError;
        }

        if (isCancelled?.()) return;

        if (gotResponse) {
          const lifecycle =
            resolveLifecycleState(completePayload, "") ||
            (streamedErrors.length ? "PARTIAL" : "COMPLETED");
          if (SUCCESS_LIFECYCLES.has(lifecycle)) {
            await finishIngestion(
              streamedErrors,
              completePayload,
              lifecycle,
              activeRunId,
            );
            return;
          }
          if (isTerminalLifecycle(lifecycle)) {
            await finishIngestion(
              streamedErrors.length
                ? streamedErrors
                : [
                    {
                      id: "run",
                      title: "Run",
                      message: "Run ended",
                    },
                  ],
              completePayload,
              lifecycle,
              activeRunId,
            );
            return;
          }
          await finishIngestion(
            streamedErrors,
            completePayload,
            lifecycle,
            activeRunId,
          );
          return;
        }

        // Segment ended without terminal response — pause, not done.
        gate = await syncLifecycleOnce(activeRunId, { isCancelled });
        if (isCancelled?.()) return;

        if (gate.kind === "awaiting_review" || hitlRequired) {
          if (gate.kind !== "awaiting_review") {
            gate = await syncLifecycleOnce(activeRunId, { isCancelled });
          }
          if (gate.kind === "awaiting_review") {
            continue;
          }
        }

        if (gate.kind === "done") {
          await finishIngestion(streamedErrors, null, gate.lifecycle, activeRunId);
          return;
        }
        if (gate.kind === "failed") {
          await finishIngestion(
            streamedErrors.length
              ? streamedErrors
              : [
                  {
                    id: "run",
                    title: "Run",
                    message: gate.status?.error || "Run failed",
                  },
                ],
            null,
            gate.lifecycle || "FAILED",
            activeRunId,
          );
          return;
        }

        // Still running after a segment end — reopen stream.
        if (gate.kind === "running") {
          continue;
        }

        await finishIngestion(
          streamedErrors.length
            ? streamedErrors
            : [
                {
                  id: "stream",
                  title: "Stream",
                  message: "Stream ended unexpectedly",
                },
              ],
          null,
          "FAILED",
          activeRunId,
        );
        return;
      }
    } finally {
      streamLoopActiveRef.current = false;
    }
  };

  const updateExceptionEdit = (index, valueKey, nextValue, originalValue) => {
    const prev = exceptionEditsRef.current || {};
    const rowEdits = { ...(prev[index] || {}) };
    if (nextValue === cellText(originalValue)) delete rowEdits[valueKey];
    else rowEdits[valueKey] = nextValue;
    const next = { ...prev };
    if (Object.keys(rowEdits).length === 0) delete next[index];
    else next[index] = rowEdits;
    exceptionEditsRef.current = next;
    setExceptionEdits(next);
  };

  const handleReviewDecision = async (action) => {
    if (!runId || !pendingReview?.stage || reviewBusy) return;

    const rows = exceptionRowsFromPending(pendingReview);
    const exceptions = rows.map((row, index) => {
      const base =
        row && typeof row === "object" && !Array.isArray(row) ? { ...row } : {};
      return {
        ...base,
        remarks: String(exceptionRemarks[index] ?? "").trim(),
      };
    });
    const editsPatch = buildDefectsPatch(
      rows,
      exceptionEditsRef.current,
      editableFieldsFromPending(pendingReview),
    );
    const isPlainDecision = action === "SKIP" || action === "REJECT_RUN";
    const resolvedAction = isPlainDecision
      ? action
      : editsPatch
        ? "EDIT_AND_APPROVE"
        : "APPROVE";

    setReviewBusy(true);
    try {
      await postCliReviewDecision(runId, pendingReview.stage, {
        action: resolvedAction,
        stage_revision: pendingReview.stage_revision,
        exceptions,
        patch: resolvedAction === "EDIT_AND_APPROVE" ? editsPatch : null,
        reviewed_item_ids: [],
        return_to_stage: null,
        propose_memory: false,
      });
      setPendingReview(null);
      setExceptionRemarks([]);
      exceptionEditsRef.current = {};
      setExceptionEdits({});
      setPhase("running");
      setTraceStatus("Running");
      const resume = resumeAfterReviewRef.current;
      resumeAfterReviewRef.current = null;
      resume?.();
    } catch (error) {
      showAlert(error?.message || "Failed to submit review decision");
    } finally {
      setReviewBusy(false);
    }
  };

  const startIngestion = async () => {
    if (isViewMode || phase !== "idle") return;
    const adoSelected = isAzureDevOpsTool(selectedTool);
    const queryUrl = adoQueryUrl.trim();
    if (adoSelected) {
      if (!queryUrl) return;
    } else {
      if (selectedTool !== FILE_UPLOAD || !file) return;
      if (!isAllowedIngestFile(file)) {
        showAlert("Only .xlsx, .xls, or .csv files are allowed");
        return;
      }
    }

    setPhase("running");
    setTraceSteps([]);
    setTraceStatus("Running");
    setRunId("");
    setStreamResponse(null);
    setArtifactUrls({});
    setRunErrors([]);
    setPendingReview(null);
    setExceptionRemarks([]);
    exceptionEditsRef.current = {};
    setExceptionEdits({});
    setOpen((prev) => ({ ...prev, trace: true, output: false }));

    const streamedErrors = [];
    const controller = new AbortController();

    try {
      const started = adoSelected
        ? await invokeCliAdoQuery(queryUrl)
        : await uploadCliIngestFile(file, {
            source_type: resolveSourceType(file),
          });
      const nextRunId = started?.run_id || started?.runId;
      if (!nextRunId) {
        throw new Error(
          adoSelected
            ? "Azure DevOps analysis started but no run_id was returned"
            : "Upload succeeded but no run_id was returned",
        );
      }

      setRunId(nextRunId);
      await runSegmentLoop(nextRunId, {
        signal: controller.signal,
        streamedErrors,
        isCancelled: () => false,
      });
    } catch (error) {
      if (error?.name === "AbortError") return;
      showAlert(error?.message || "Failed to start ingestion");
      await finishIngestion(
        [
          {
            id: "ingestion",
            title: "Ingestion",
            message: error?.message || "Failed to start ingestion",
          },
        ],
        null,
        "FAILED",
      );
    }
  };

  const handleReportDownload = async (reportType) => {
    if (!runId) return;
    try {
      setDownloadingKey(reportType);
      await downloadCliReport(runId, reportType);
    } catch {
      // downloadCliReport already shows showAlert
    } finally {
      setDownloadingKey("");
    }
  };

  const handleReportPreview = (reportType) => {
    if (!runId) return;
    const url =
      artifactUrls?.[reportType] || getCliReportDownloadPath(runId, reportType);
    setPreview({
      open: true,
      url,
      fileName: getCliReportFileName(reportType, runId),
      fetchOptions: getCliFetchOptions(),
    });
  };

  const handleDownloadAll = async () => {
    if (!runId) return;
    try {
      setDownloadingKey("all");
      await downloadAllCliReports(runId);
    } catch {
      // downloadAllCliReports already shows showAlert
    } finally {
      setDownloadingKey("");
    }
  };

  const adoSelected = isAzureDevOpsTool(selectedTool);
  const canStart =
    !isViewMode &&
    phase === "idle" &&
    (adoSelected
      ? Boolean(adoQueryUrl.trim())
      : selectedTool === FILE_UPLOAD && Boolean(file));

  const inputsDisabled = isViewMode || phase !== "idle";
  const isViewRunLoading = isViewMode && !viewRunReady;
  const outputErrors =
    runErrors.length > 0 ? runErrors : collectRunErrors(traceSteps);
  const hasErrors = outputErrors.length > 0 || phase === "failed";
  const unifiedStatusLabel = isViewRunLoading
    ? "Loading"
    : phase === "awaiting_review"
      ? "Awaiting review"
      : phase === "running"
        ? "Running"
        : phase === "idle"
          ? "Ready"
          : settledStatusLabel(lifecycleState, viewRunStatus, hasErrors);
  const unifiedStatusTone = statusPillTone(unifiedStatusLabel);
  const availableReports = REPORT_OPTIONS.filter((item) =>
    Boolean(artifactUrls?.[item.key]),
  );
  const hasReportFiles = availableReports.length > 0;
  const isOutputSettled = phase === "done" || phase === "failed";
  const reviewStageId = pendingReview?.stage
    ? String(pendingReview.stage)
    : "";
  const reviewExceptions = exceptionRowsFromPending(pendingReview);
  const reviewEditableFields = editableFieldMap(
    editableFieldsFromPending(pendingReview),
  );
  const reviewExceptionColumns = exceptionColumnKeys(reviewExceptions);
  const hasExceptionEdits = Object.values(exceptionEdits).some(
    (rowEdits) => rowEdits && Object.keys(rowEdits).length > 0,
  );

  const updateAssistantMessage = (assistantId, updater) => {
    setChatMessages((prev) =>
      prev.map((message) => {
        if (message.id !== assistantId) return message;
        return typeof updater === "function" ? updater(message) : { ...message, ...updater };
      }),
    );
  };

  const handleChatWsMessage = (data) => {
    const assistantId = chatAssistantIdRef.current;
    if (!assistantId || !data || typeof data !== "object") return;

    const type = String(data.type || "").toLowerCase();
    const elapsed = formatTraceElapsed(chatTurnStartedAtRef.current);

    if (type === "started") {
      if (!chatTurnStartedAtRef.current) {
        chatTurnStartedAtRef.current = Date.now();
      }
      updateAssistantMessage(assistantId, {
        status: "thinking",
        messageId: data.message_id || undefined,
        thinkingStep: "Pulse is on it…",
        traceOpen: true,
      });
      return;
    }

    if (type === "thinking") {
      const detail =
        data.step || data.detail || data.content || "Thinking…";
      updateAssistantMessage(assistantId, {
        status: "thinking",
        thinkingStep: detail,
        traceOpen: true,
      });
      return;
    }

    if (isReasoningTracePayload(data)) {
      const eventName = data.event || "";
      const detail = resolveTraceDetail(data);
      if (!eventName) return;

      updateAssistantMessage(assistantId, (message) => ({
        ...message,
        status: message.content ? "streaming" : "thinking",
        thinkingStep: detail || eventName || message.thinkingStep,
        traceOpen: true,
        activity: [
          ...(message.activity || []),
          {
            type: "reasoning_trace",
            event: eventName,
            detail,
            time: elapsed,
          },
        ].slice(-40),
      }));
      return;
    }

    if (type === "tool_call" || type === "tool_result") {
      updateAssistantMessage(assistantId, (message) => ({
        ...message,
        status: message.content ? "streaming" : "thinking",
        thinkingStep:
          data.step || data.tool || data.detail || message.thinkingStep,
        traceOpen: true,
      }));
      return;
    }

    if (type === "chunk") {
      const piece = data.content ?? data.chunk ?? "";
      if (!piece) return;
      updateAssistantMessage(assistantId, (message) => ({
        ...message,
        status: "streaming",
        content: `${message.content || ""}${piece}`,
        thinkingStep: "",
      }));
      return;
    }

    if (type === "warning") {
      const warning =
        data.content || data.message || data.detail || "Warning from chat";
      updateAssistantMessage(assistantId, (message) => ({
        ...message,
        warning,
      }));
      setChatError(String(warning));
      return;
    }

    if (type === "done") {
      updateAssistantMessage(assistantId, (message) => ({
        ...message,
        status: "done",
        messageId: data.message_id || message.messageId,
        thinkingStep: "",
        traceOpen: message.traceOpen !== false,
        traceLoaded: true,
      }));
      chatAssistantIdRef.current = null;
      setChatBusy(false);
      chatSessionRef.current?.close?.();
      chatSessionRef.current = null;
      chatTurnStartedAtRef.current = null;
      return;
    }

    if (type === "error") {
      const errorText =
        data.content || data.message || data.detail || "Chat failed";
      updateAssistantMessage(assistantId, {
        status: "error",
        error: String(errorText),
        thinkingStep: "",
      });
      setChatError(String(errorText));
      chatAssistantIdRef.current = null;
      setChatBusy(false);
      chatSessionRef.current?.close?.();
      chatSessionRef.current = null;
      chatTurnStartedAtRef.current = null;
    }
  };

  const handleChatSend = async () => {
    const promptValue = chatDraft.trim();
    if (!chatEnabled || !promptValue || chatBusy || !runId || !chatHistoryReady)
      return;

    const userId = createLocalMessageId("user");
    const assistantId = createLocalMessageId("assistant");
    chatAssistantIdRef.current = assistantId;
    chatTurnStartedAtRef.current = Date.now();
    setChatError("");
    setChatDraft("");
    setChatBusy(true);
    setChatMessages((prev) => [
      ...prev,
      {
        id: userId,
        role: "user",
        content: promptValue,
        status: "done",
      },
      {
        id: assistantId,
        role: "assistant",
        content: "",
        status: "thinking",
        thinkingStep: "Connecting…",
        activity: [],
        traceOpen: true,
        traceLoaded: false,
      },
    ]);

    try {
      chatSessionRef.current?.close?.();
      const session = createCliRunChatSession(runId, {
        onMessage: handleChatWsMessage,
        onError: () => {
          if (!chatAssistantIdRef.current) return;
          updateAssistantMessage(chatAssistantIdRef.current, {
            status: "error",
            error: "Chat connection error",
            thinkingStep: "",
          });
          setChatError("Chat connection error");
          chatAssistantIdRef.current = null;
          setChatBusy(false);
        },
        onClose: () => {
          if (!chatAssistantIdRef.current) return;
          // Unexpected close mid-turn
          updateAssistantMessage(chatAssistantIdRef.current, (message) => {
            if (message.status === "done" || message.status === "error") {
              return message;
            }
            return {
              ...message,
              status: message.content ? "done" : "error",
              error: message.content
                ? undefined
                : message.error || "Chat connection closed",
              thinkingStep: "",
            };
          });
          if (chatAssistantIdRef.current) {
            setChatBusy(false);
            chatAssistantIdRef.current = null;
          }
        },
      });
      chatSessionRef.current = session;
      await session.connect();
      session.send(promptValue);
    } catch (error) {
      updateAssistantMessage(assistantId, {
        status: "error",
        error: error?.message || "Failed to start chat",
        thinkingStep: "",
      });
      setChatError(error?.message || "Failed to start chat");
      chatAssistantIdRef.current = null;
      setChatBusy(false);
      chatSessionRef.current?.close?.();
      chatSessionRef.current = null;
    }
  };

  const handleChatKeyDown = (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      handleChatSend();
    }
  };

  return (
    <div className="cli-ingest-root cli-ingest d-flex flex-column overflow-hidden">
      <header className="cli-ingest-topbar d-flex align-items-center justify-content-between">
        <div className="cli-ingest-topbar-left d-flex align-items-center min-w-0">
          {onBack ? (
            <button
              type="button"
              className="cli-ingest-icon-btn d-flex align-items-center justify-content-center"
              onClick={onBack}
              title="Back to Test Coverage Intelligence"
            >
              <CliIcon icon={ArrowLeft} />
            </button>
          ) : null}
          <div className="cli-ingest-topbar-icon d-inline-flex align-items-center justify-content-center">
            <CliIcon icon={ScanSearch} />
          </div>
          <div className="cli-ingest-topbar-text min-w-0 overflow-hidden">
            <div className="cli-ingest-topbar-title">Closed-Loop Release Intelligence</div>
            <div className="cli-ingest-topbar-sub">
              {isViewMode
                ? `Viewing run ${viewRunId}`
                : "Release-level quality analysis and continuous improvement"}
            </div>
          </div>
        </div>
        <span
          className={`cli-ingest-status-pill d-inline-flex align-items-center ${unifiedStatusTone}`}
        >
          {unifiedStatusLabel}
        </span>
      </header>

      <div className="cli-ingest-workspace d-flex overflow-hidden">
        {/* INPUT */}
        <section
          className={`cli-ingest-panel d-flex flex-column min-w-0 overflow-hidden ${
            open.input ? "" : "is-collapsed"
          }`}
          style={open.input ? { flex: `${PANEL_WIDTHS.input} 1 0` } : undefined}
        >
          <div className="cli-ingest-panel-header d-flex align-items-center justify-content-between min-w-0">
            <div className="cli-ingest-panel-heading d-flex align-items-center min-w-0">
              <span className="cli-ingest-panel-badge d-inline-flex align-items-center justify-content-center">
                <CliIcon icon={Upload} />
              </span>
              <div className="min-w-0 overflow-hidden">
                <div className="cli-ingest-panel-title">Release Data Input</div>
                <div className="cli-ingest-panel-sub">Provide release-level defect and quality engineering documents for analysis</div>
              </div>
            </div>
            <button
              type="button"
              className="cli-ingest-collapse-btn d-inline-flex align-items-center justify-content-center"
              aria-label="Hide Input column"
              aria-expanded="true"
              title="Hide Input column"
              onClick={() => togglePanel("input")}
            >
              <CliIcon icon={PanelLeftClose} />
            </button>
          </div>

          <div className="cli-ingest-panel-body w-100">
            {isViewRunLoading ? (
              <CliPanelLoading label="Loading run…" />
            ) : (
              <>
            <div className="cli-ingest-field">
              <label htmlFor="cli-ingest-tool">Tool Selection</label>
              <select
                id="cli-ingest-tool"
                className="w-100"
                value={selectedTool}
                onChange={(e) => handleToolChange(e.target.value)}
                disabled={inputsDisabled}
              >
                <option value="" disabled>
                  Select a tool
                </option>
                {platformMappings.map((m) => (
                  <option key={m.id || m.value} value={m.value}>
                    {m.value}
                  </option>
                ))}
                {adoSelected &&
                !platformMappings.some((item) => item.value === selectedTool) ? (
                  <option value={selectedTool}>Azure DevOps</option>
                ) : null}
                {adoSelected && isViewMode ? null : (
                  <option value={FILE_UPLOAD}>File Upload</option>
                )}
              </select>
            </div>

            {selectedTool === FILE_UPLOAD ? (
              <div className="cli-ingest-field">
                <label>File upload</label>
                <div
                  className={`cli-ingest-dropzone d-flex flex-column align-items-center gap-2 ${
                    hot ? "hot" : ""
                  } ${file ? "has-file" : ""} ${inputsDisabled ? "is-locked" : ""}`}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setHot(true);
                  }}
                  onDragLeave={() => setHot(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setHot(false);
                    if (!inputsDisabled) onFiles(e.dataTransfer.files);
                  }}
                  onClick={() => {
                    if (!inputsDisabled) {
                      document.getElementById("cli-ingest-file-input")?.click();
                    }
                  }}
                >
                  {file ? (
                    <div className="cli-ingest-file-chip d-flex align-items-center w-100">
                      <span className="cli-ingest-file-chip-icon d-inline-flex align-items-center justify-content-center">
                        <CliIcon icon={FileText} />
                      </span>
                      <div className="cli-ingest-file-chip-meta min-w-0">
                        <div className="cli-ingest-file-chip-name">{file.name}</div>
                        <div className="cli-ingest-file-chip-hint">
                          {inputsDisabled
                            ? formatFileSize(file.size)
                            : [formatFileSize(file.size), "Click to replace"]
                                .filter(Boolean)
                                .join(" · ")}
                        </div>
                      </div>
                      {inputsDisabled ? null : (
                      <button
                        type="button"
                        className="cli-ingest-file-remove d-inline-flex align-items-center justify-content-center"
                        aria-label={`Remove ${file.name}`}
                        title="Remove file"
                        onClick={clearFile}
                      >
                        <CliIcon icon={X} />
                      </button>
                      )}
                    </div>
                  ) : (
                    <>
                      <CliIcon icon={Upload} />
                      <span>
                        {isViewMode
                          ? "File upload is disabled while viewing a past run"
                          : "Drag & drop a .xlsx, .xls, or .csv file here, or click to browse"}
                      </span>
                    </>
                  )}
                  <input
                    id="cli-ingest-file-input"
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    hidden
                    disabled={inputsDisabled}
                    onChange={(e) => onFiles(e.target.files)}
                  />
                </div>
              </div>
            ) : null}

            {adoSelected ? (
              <div className="cli-ingest-field">
                <label htmlFor="cli-ingest-ado-query-url">
                  Azure DevOps Defect Query URL
                </label>
                <input
                  id="cli-ingest-ado-query-url"
                  type="text"
                  className="w-100"
                  value={adoQueryUrl}
                  placeholder="Paste the URL of your saved Azure DevOps defect query"
                  disabled={inputsDisabled}
                  onChange={(event) => setAdoQueryUrl(event.target.value)}
                />
              </div>
            ) : null}

            <button
              type="button"
              className="cli-ingest-primary-btn w-100 d-flex align-items-center justify-content-center gap-2"
              disabled={!canStart}
              onClick={startIngestion}
            >
              <CliIcon icon={ScanSearch} />
              {isViewMode
                ? "Viewing run"
                : phase === "running" || phase === "awaiting_review"
                  ? "Processing.."
                  : "Start Release Analysis"}
            </button>
              </>
            )}
          </div>

          <button
            type="button"
            className="cli-ingest-collapse-rail d-flex flex-column align-items-center"
            aria-hidden={open.input}
            aria-label="Show Input column"
            aria-expanded="false"
            title="Show Input column"
            onClick={() => togglePanel("input")}
          >
            <span className="cli-ingest-collapse-btn d-inline-flex align-items-center justify-content-center">
              <CliIcon icon={PanelLeftOpen} />
            </span>
            <span className="cli-ingest-rail-label">INPUT</span>
          </button>
        </section>

        {/* REASONING TRACE */}
        <section
          className={`cli-ingest-panel cli-ingest-trace d-flex flex-column min-w-0 overflow-hidden ${
            open.trace ? "" : "is-collapsed"
          }`}
          style={open.trace ? { flex: `${PANEL_WIDTHS.trace} 1 0` } : undefined}
        >
          <div className="cli-ingest-panel-header d-flex align-items-center justify-content-between min-w-0">
            <div className="cli-ingest-panel-heading d-flex align-items-center min-w-0">
              <span className="cli-ingest-panel-badge d-inline-flex align-items-center justify-content-center">
                <CliIcon icon={Workflow} />
              </span>
              <div className="min-w-0 overflow-hidden">
                <div className="cli-ingest-panel-title">Release Intelligence Analysis</div>
                <div className="cli-ingest-panel-sub">Analysis execution and quality insights</div>
              </div>
            </div>
            <div className="cli-ingest-header-actions d-flex align-items-center">
              <span
                className={`cli-ingest-status-pill d-inline-flex align-items-center ${unifiedStatusTone}`}
              >
                {unifiedStatusLabel}
              </span>
              <button
                type="button"
                className="cli-ingest-collapse-btn d-inline-flex align-items-center justify-content-center"
                aria-label="Hide Trace column"
                aria-expanded="true"
                title="Hide Trace column"
                onClick={() => togglePanel("trace")}
              >
                <CliIcon icon={PanelLeftClose} />
              </button>
            </div>
          </div>

          <div className="cli-ingest-panel-body w-100" ref={traceBodyRef}>
            {isViewRunLoading ? (
              <CliPanelLoading label="Loading trace…" />
            ) : phase === "idle" && !traceSteps.length ? (
              <div className="cli-ingest-empty d-flex align-items-center justify-content-center">
                Start analysis to view processing stages, quality analysis and reasoning steps.
              </div>
            ) : !traceSteps.length ? (
              <div className="cli-ingest-empty d-flex align-items-center justify-content-center">
                Waiting for stream events…
              </div>
            ) : (
              <div className="cli-ingest-steps d-flex flex-column">
                {traceSteps.map((step) => {
                  const showReview =
                    Boolean(pendingReview) &&
                    reviewStageId &&
                    (step.id === reviewStageId ||
                      String(step.id).toLowerCase() ===
                        reviewStageId.toLowerCase());
                  const done = !showReview && step.status === "COMPLETED";
                  const failed = !showReview && step.status === "FAILED";
                  const active =
                    showReview || step.status === "RUNNING";
                  const pending =
                    !showReview && step.status === "PENDING";
                  return (
                    <div
                      key={step.id}
                      className={`cli-ingest-step d-flex ${done ? "done" : ""} ${
                        active ? "active" : ""
                      } ${failed ? "failed" : ""} ${pending ? "pending" : ""} ${
                        showReview ? "is-review" : ""
                      }`}
                    >
                      <span className="cli-ingest-step-icon d-inline-flex align-items-center justify-content-center">
                        {done ? (
                          <CliIcon icon={Check} />
                        ) : failed ? (
                          <CliIcon icon={X} />
                        ) : active ? (
                          <span className="cli-spin" aria-hidden="true">
                            <CliIcon icon={LoaderCircle} />
                          </span>
                        ) : pending ? (
                          <CliIcon icon={Circle} />
                        ) : null}
                      </span>
                      <div className="cli-ingest-step-body min-w-0">
                        <div className="cli-ingest-step-title">{step.title}</div>
                        {!showReview && step.detail ? (
                          <div className="cli-ingest-step-detail">{step.detail}</div>
                        ) : null}
                        {showReview ? (
                          <div className="cli-ingest-step-review">
                            {reviewExceptions.length > 0 ? (
                              <div className="cli-ingest-exceptions-scroll">
                                <table className="cli-ingest-exceptions-table">
                                  <thead>
                                    <tr>
                                      {reviewExceptionColumns.map((key) => {
                                        const field = reviewEditableFields.get(key);
                                        const label = formatExceptionColumnLabel(
                                          key,
                                          field,
                                        );
                                        return (
                                          <th
                                            key={key}
                                            scope="col"
                                            className={field ? "is-editable" : undefined}
                                            title={label}
                                          >
                                            {label}
                                          </th>
                                        );
                                      })}
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {reviewExceptions.map((row, index) => (
                                      <tr key={index}>
                                        {reviewExceptionColumns.map((key) => {
                                          const field = reviewEditableFields.get(key);
                                          const columnLabel = formatExceptionColumnLabel(
                                            key,
                                            field,
                                          );
                                          if (!field) {
                                            const text = formatExceptionCell(row?.[key]);
                                            return (
                                              <td
                                                key={key}
                                                className={`${
                                                  isWideExceptionColumn(key) ? "is-wrap" : ""
                                                } ${text ? "" : "is-empty"}`.trim()}
                                                title={text || undefined}
                                              >
                                                {text || "—"}
                                              </td>
                                            );
                                          }
                                          const valueKey = String(
                                            field.value_key || field.key || key,
                                          );
                                          const original = cellText(
                                            row?.[valueKey] ?? row?.[key],
                                          );
                                          const selected =
                                            exceptionEdits[index]?.[valueKey] ??
                                            original;
                                          const options = editableFieldOptions(field);
                                          const known = new Set(
                                            options.map((option) => option.value),
                                          );
                                          const useSelect =
                                            isSelectControl(field) || options.length > 0;
                                          return (
                                            <td
                                              key={key}
                                              className={
                                                isWideExceptionColumn(key) ? "is-wrap" : undefined
                                              }
                                            >
                                              {useSelect ? (
                                                <select
                                                  value={selected}
                                                  disabled={reviewBusy}
                                                  aria-label={`${columnLabel} for row ${index + 1}`}
                                                  onChange={(event) =>
                                                    updateExceptionEdit(
                                                      index,
                                                      valueKey,
                                                      event.target.value,
                                                      original,
                                                    )
                                                  }
                                                >
                                                  {!known.has(selected) ? (
                                                    <option value={selected}>
                                                      {selected === "" ? "—" : selected}
                                                    </option>
                                                  ) : null}
                                                  {options.map((option) => (
                                                    <option
                                                      key={option.value}
                                                      value={option.value}
                                                    >
                                                      {option.label}
                                                    </option>
                                                  ))}
                                                </select>
                                              ) : (
                                                <input
                                                  type="text"
                                                  value={selected}
                                                  disabled={reviewBusy}
                                                  aria-label={`${columnLabel} for row ${index + 1}`}
                                                  onChange={(event) =>
                                                    updateExceptionEdit(
                                                      index,
                                                      valueKey,
                                                      event.target.value,
                                                      original,
                                                    )
                                                  }
                                                />
                                              )}
                                            </td>
                                          );
                                        })}
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            ) : null}
                            <div className="cli-ingest-step-review-actions">
                              <button
                                type="button"
                                className="cli-ingest-primary-btn d-inline-flex align-items-center justify-content-center gap-2"
                                disabled={reviewBusy}
                                onClick={() =>
                                  handleReviewDecision(
                                    hasExceptionEdits
                                      ? "EDIT_AND_APPROVE"
                                      : "APPROVE",
                                  )
                                }
                              >
                                {reviewBusy ? (
                                  <span className="cli-spin" aria-hidden="true">
                                    <CliIcon icon={LoaderCircle} />
                                  </span>
                                ) : (
                                  <CliIcon icon={Check} />
                                )}
                                {hasExceptionEdits ? "Edit and Approve" : "Approve"}
                              </button>
                              <button
                                type="button"
                                className="cli-ingest-step-review-skip d-inline-flex align-items-center justify-content-center gap-2"
                                disabled={reviewBusy}
                                onClick={() => handleReviewDecision("SKIP")}
                              >
                                <CliIcon icon={SkipForward} />
                                Skip
                              </button>
                              <button
                                type="button"
                                className="cli-ingest-step-review-deny d-inline-flex align-items-center justify-content-center gap-2"
                                disabled={reviewBusy}
                                onClick={() => setStopWorkflowOpen(true)}
                              >
                                <CliIcon icon={X} />
                                Stop Workflow
                              </button>
                            </div>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <button
            type="button"
            className="cli-ingest-collapse-rail d-flex flex-column align-items-center"
            aria-hidden={open.trace}
            aria-label="Show Trace column"
            aria-expanded="false"
            title="Show Trace column"
            onClick={() => togglePanel("trace")}
          >
            <span className="cli-ingest-collapse-btn d-inline-flex align-items-center justify-content-center">
              <CliIcon icon={PanelLeftOpen} />
            </span>
            <span className="cli-ingest-rail-label">TRACE</span>
          </button>
        </section>

        {/* OUTPUT */}
        <section
          className={`cli-ingest-panel cli-ingest-output d-flex flex-column min-w-0 overflow-hidden ${
            open.output ? "" : "is-collapsed"
          }`}
          style={open.output ? { flex: `${PANEL_WIDTHS.output} 1 0` } : undefined}
        >
          <div className="cli-ingest-panel-header d-flex align-items-center justify-content-between min-w-0">
            <div className="cli-ingest-panel-heading d-flex align-items-center min-w-0">
              <span className="cli-ingest-panel-badge d-inline-flex align-items-center justify-content-center">
                <CliIcon icon={outputTab === "chat" ? MessageCircle : CircleCheck} />
              </span>
              <div className="min-w-0 overflow-hidden">
                <div className="cli-ingest-panel-title">
                  {outputTab === "chat" ? "Chat" : "Release Intelligence Output"}
                </div>
                <div className="cli-ingest-panel-sub">
                  {outputTab === "chat"
                    ? "Ask about this run"
                    : "Reports, leakage insights, quality gaps and recommendations"}
                </div>
              </div>
            </div>
            <div className="cli-ingest-header-actions d-flex align-items-center">
              {isViewRunLoading ||
              phase === "done" ||
              phase === "failed" ||
              phase === "running" ||
              phase === "awaiting_review" ? (
                <span
                  className={`cli-ingest-status-pill d-inline-flex align-items-center ${unifiedStatusTone}`}
                >
                  {unifiedStatusLabel}
                </span>
              ) : null}
              <button
                type="button"
                className="cli-ingest-collapse-btn d-inline-flex align-items-center justify-content-center"
                aria-label="Hide Output column"
                aria-expanded="true"
                title="Hide Output column"
                onClick={() => togglePanel("output")}
              >
                <CliIcon icon={PanelRightClose} />
              </button>
            </div>
          </div>

          {chatEnabled ? (
            <div
              className="cli-ingest-output-toggle"
              role="tablist"
              aria-label="Output view"
            >
              <button
                type="button"
                role="tab"
                aria-selected={outputTab === "reports"}
                className={`cli-ingest-output-toggle-btn ${
                  outputTab === "reports" ? "is-active" : ""
                }`}
                onClick={() => setOutputTab("reports")}
              >
                Reports
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={outputTab === "chat"}
                className={`cli-ingest-output-toggle-btn ${
                  outputTab === "chat" ? "is-active" : ""
                }`}
                onClick={() => setOutputTab("chat")}
              >
                Chat
              </button>
            </div>
          ) : null}

          <div
            className={`cli-ingest-panel-body w-100 ${
              outputTab === "chat" && chatEnabled ? "is-chat" : ""
            }`}
          >
            {isViewRunLoading ? (
              <CliPanelLoading label="Loading output…" />
            ) : outputTab === "chat" && chatEnabled ? (
              <div className="cli-ingest-run-chat d-flex flex-column">
                <div
                  ref={chatThreadRef}
                  className="cli-ingest-run-chat-thread"
                  aria-live="polite"
                >
                  {!chatHistoryReady ? (
                    <div
                      className="cli-ingest-run-chat-loading d-flex flex-column align-items-center justify-content-center gap-2"
                      role="status"
                      aria-live="polite"
                    >
                      <span className="cli-spin" aria-hidden="true">
                        <CliIcon icon={LoaderCircle} size={22} />
                      </span>
                      <span className="cli-ingest-run-chat-loading-text">
                        Loading conversation…
                      </span>
                    </div>
                  ) : chatMessages.length === 0 ? (
                    <div className="cli-ingest-run-chat-empty">
                      <p className="cli-ingest-run-chat-empty-title">
                        Ask about this run
                      </p>
                      <p className="cli-ingest-run-chat-empty-sub">
                        Summarize defects, leakage, or dig into any report
                        finding for this analysis.
                      </p>
                    </div>
                  ) : (
                    chatMessages.map((message) => {
                      const activityLabel = assistantActivityLabel(message);
                      const isAssistant = message.role === "assistant";
                      const isLive =
                        isAssistant &&
                        (message.status === "thinking" ||
                          message.status === "streaming");
                      const showTrace =
                        isAssistant &&
                        ((message.activity && message.activity.length > 0) ||
                          isLive);

                      return (
                        <div
                          key={message.id}
                          className={`cli-ingest-run-chat-bubble ${message.role}`}
                        >
                          <div className="cli-ingest-run-chat-bubble-role">
                            {message.role === "user" ? "You" : "Assistant"}
                          </div>

                          {isLive && activityLabel && !message.content ? (
                            <div className="cli-ingest-run-chat-status d-inline-flex align-items-center gap-2">
                              <span className="cli-spin" aria-hidden="true">
                                <CliIcon icon={LoaderCircle} />
                              </span>
                              <span>{activityLabel}</span>
                            </div>
                          ) : null}

                          {showTrace ? (
                            <CliReasoningTrace
                              trace={message.activity || []}
                              open={message.traceOpen !== false}
                              liveStatus={isLive ? activityLabel : ""}
                              isLive={isLive}
                              onToggle={() =>
                                updateAssistantMessage(message.id, (prev) => ({
                                  ...prev,
                                  traceOpen: !(prev.traceOpen !== false),
                                }))
                              }
                            />
                          ) : null}

                          {message.content ? (
                            <div className="cli-ingest-run-chat-bubble-text">
                              {isAssistant ? (
                                <ReactMarkdown
                                  remarkPlugins={[remarkGfm]}
                                  rehypePlugins={[rehypeSanitize]}
                                >
                                  {message.content}
                                </ReactMarkdown>
                              ) : (
                                message.content
                              )}
                            </div>
                          ) : null}

                          {message.status === "error" && message.error ? (
                            <div className="cli-ingest-run-chat-status">
                              {message.error}
                            </div>
                          ) : null}

                          {message.warning ? (
                            <div className="cli-ingest-run-chat-warning">
                              {message.warning}
                            </div>
                          ) : null}
                        </div>
                      );
                    })
                  )}
                </div>

                {chatError ? (
                  <div className="cli-ingest-run-chat-error" role="alert">
                    {chatError}
                  </div>
                ) : null}

                <div className="cli-ingest-run-chat-composer">
                  <div className="cli-ingest-run-chat-composer-shell">
                    <textarea
                      ref={chatInputRef}
                      className="cli-ingest-chat-input"
                      rows={1}
                      value={chatDraft}
                      onChange={(event) => setChatDraft(event.target.value)}
                      onKeyDown={handleChatKeyDown}
                      placeholder="Ask something about this run…"
                      aria-label="Chat message"
                      title="Enter to send · Shift+Enter for new line"
                      disabled={chatBusy || !chatHistoryReady}
                    />
                    <button
                      type="button"
                      className="cli-ingest-run-chat-send-btn d-inline-flex align-items-center justify-content-center"
                      disabled={
                        !chatDraft.trim() || chatBusy || !chatHistoryReady
                      }
                      onClick={handleChatSend}
                      title={chatBusy ? "Thinking…" : "Send"}
                      aria-label={chatBusy ? "Thinking" : "Send"}
                    >
                      {chatBusy ? (
                        <span className="cli-spin" aria-hidden="true">
                          <CliIcon icon={LoaderCircle} />
                        </span>
                      ) : (
                        <CliIcon icon={Send} />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            ) : phase === "idle" ? (
              <div className="cli-ingest-empty d-flex align-items-center justify-content-center">
               Release intelligence reports and recommendations appear after analysis completes.
              </div>
            ) : !reportsEnabled &&
              (phase === "running" || phase === "awaiting_review") ? (
              <div className="cli-ingest-empty d-flex align-items-center justify-content-center">
                {phase === "awaiting_review"
                  ? "Waiting for review decision…"
                  : "Waiting for output…"}
              </div>
            ) : !reportsEnabled && isOutputSettled ? (
              <div className="cli-ingest-output-content">
                {outputErrors.length ? (
                  <div className="cli-ingest-output-errors d-flex flex-column gap-2">
                    {outputErrors.map((errorItem) => (
                      <div
                        key={`${errorItem.id}-${errorItem.message}`}
                        className="cli-ingest-step failed d-flex"
                      >
                        <span className="cli-ingest-step-icon d-inline-flex align-items-center justify-content-center">
                          <CliIcon icon={X} />
                        </span>
                        <div className="min-w-0">
                          <div className="cli-ingest-step-title">
                            {errorItem.title || "Error"}
                          </div>
                          <div className="cli-ingest-step-detail">
                            {errorItem.message}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : null}
                <div className="cli-ingest-empty d-flex align-items-center justify-content-center">
                  {hasErrors ? "No Files found" : "Reports unavailable for this run"}
                </div>
              </div>
            ) : reportsEnabled && (hasReportFiles || isOutputSettled || outputErrors.length) ? (
              <div className="cli-ingest-output-content">
                <h2 className="d-flex align-items-center gap-2">
                  <CliIcon icon={hasErrors ? X : CircleCheck} />
                  {hasErrors
                    ? "Ingestion finished with errors"
                    : "Ingestion complete"}
                </h2>
                <p>
                  Run ID: <strong>{runId || "—"}</strong>
                  <br />
                  Source: <strong>{file?.name || (adoSelected ? adoQueryUrl.trim() : "") || "—"}</strong>
                  <br />
                  Tool:{" "}
                  <strong>
                    {toolDisplayLabel(selectedTool, platformMappings)}
                  </strong>
                </p>

                {outputErrors.length ? (
                  <div className="cli-ingest-output-errors d-flex flex-column gap-2">
                    {outputErrors.map((errorItem) => (
                      <div
                        key={`${errorItem.id}-${errorItem.message}`}
                        className="cli-ingest-step failed d-flex"
                      >
                        <span className="cli-ingest-step-icon d-inline-flex align-items-center justify-content-center">
                          <CliIcon icon={X} />
                        </span>
                        <div className="min-w-0">
                          <div className="cli-ingest-step-title">
                            {errorItem.title || "Error"}
                          </div>
                          <div className="cli-ingest-step-detail">
                            {errorItem.message}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : null}

                {hasReportFiles ? (
                  <div className="cli-ingest-reports">
                    <div className="cli-ingest-reports-title">Reports</div>
                    <div className="cli-ingest-report-list d-flex flex-column">
                      {availableReports.map((report) => (
                        <div
                          key={report.key}
                          className="cli-ingest-report-row d-flex align-items-center justify-content-between gap-2"
                        >
                          <span className="d-flex align-items-center gap-2 min-w-0">
                            <CliIcon icon={FileText} />
                            <span className="cli-ingest-report-label">
                              {report.label}
                            </span>
                          </span>
                          <span className="cli-ingest-report-actions d-inline-flex align-items-center gap-1">
                            <button
                              type="button"
                              className="cli-ingest-report-action-btn d-inline-flex align-items-center gap-1"
                              disabled={Boolean(downloadingKey)}
                              onClick={() => handleReportPreview(report.key)}
                              title={`Preview ${report.label}`}
                            >
                              <CliIcon icon={Eye} />
                              Preview
                            </button>
                            <button
                              type="button"
                              className="cli-ingest-report-action-btn d-inline-flex align-items-center gap-1"
                              disabled={Boolean(downloadingKey)}
                              onClick={() => handleReportDownload(report.key)}
                              title={`Download ${report.label}`}
                            >
                              {downloadingKey === report.key ? (
                                <span className="cli-spin" aria-hidden="true">
                                  <CliIcon icon={LoaderCircle} />
                                </span>
                              ) : (
                                <CliIcon icon={Download} />
                              )}
                              Download
                            </button>
                          </span>
                        </div>
                      ))}
                    </div>
                    <button
                      type="button"
                      className="cli-ingest-primary-btn w-100 d-flex align-items-center justify-content-center gap-2"
                      disabled={Boolean(downloadingKey) || !runId}
                      onClick={handleDownloadAll}
                    >
                      {downloadingKey === "all" ? (
                        <span className="cli-spin" aria-hidden="true">
                          <CliIcon icon={LoaderCircle} />
                        </span>
                      ) : (
                        <CliIcon icon={Download} />
                      )}
                      {downloadingKey === "all"
                        ? "Preparing zip…"
                        : "Download All (.zip)"}
                    </button>
                  </div>
                ) : (
                  <div className="cli-ingest-empty d-flex align-items-center justify-content-center">
                    No Files found
                  </div>
                )}
              </div>
            ) : (
              <div className="cli-ingest-empty d-flex align-items-center justify-content-center">
                Waiting for output…
              </div>
            )}
          </div>

          <button
            type="button"
            className="cli-ingest-collapse-rail d-flex flex-column align-items-center"
            aria-hidden={open.output}
            aria-label="Show Output column"
            aria-expanded="false"
            title="Show Output column"
            onClick={() => togglePanel("output")}
          >
            <span className="cli-ingest-collapse-btn d-inline-flex align-items-center justify-content-center">
              <CliIcon icon={PanelRightOpen} />
            </span>
            <span className="cli-ingest-rail-label">OUTPUT</span>
          </button>
        </section>
      </div>

      <ConfirmDialog
        open={stopWorkflowOpen}
        title="Stop Workflow?"
        message="Are you sure you want to stop this workflow? This action may stop the workflow from proceeding."
        confirmLabel="Confirm"
        onConfirm={() => {
          setStopWorkflowOpen(false);
          handleReviewDecision("REJECT_RUN");
        }}
        onCancel={() => setStopWorkflowOpen(false)}
      />

      <FilePreviewModal
        open={preview.open}
        url={preview.url}
        fileName={preview.fileName}
        baseUrl={BASE_URL}
        fetchOptions={preview.fetchOptions}
        onClose={() =>
          setPreview({
            open: false,
            url: "",
            fileName: "",
            fetchOptions: undefined,
          })
        }
      />
    </div>
  );
}
