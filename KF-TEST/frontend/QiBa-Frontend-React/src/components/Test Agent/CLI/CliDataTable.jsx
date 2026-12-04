import React, { useEffect, useMemo, useState } from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TablePagination,
  IconButton,
  Tooltip,
  Typography,
} from "@mui/material";
import { Download, Eye, LoaderCircle } from "lucide-react";
import { openCliDownloadUrl } from "./cliService";

const MAX_VISIBLE_COLS = 8;
const DEFAULT_ROWS_PER_PAGE = 5;
const EMPTY_ROWS = [];
const ACTIONS_IDS = new Set(["actions", "action"]);
const STATUS_IDS = new Set(["status"]);
const RUN_ID_KEYS = new Set(["run_id", "runid", "run id"]);

function normalizeColumnKey(value = "") {
  return String(value)
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
}

function isRunIdColumn(column) {
  const id = normalizeColumnKey(column?.id);
  const label = normalizeColumnKey(column?.label);
  return (
    RUN_ID_KEYS.has(id) ||
    RUN_ID_KEYS.has(label) ||
    id === "run_id" ||
    label === "run_id"
  );
}
function toSnake(id = "") {
  return String(id).replace(/[A-Z]/g, (m) => `_${m.toLowerCase()}`);
}

function toCamel(id = "") {
  return String(id).replace(/_([a-z])/g, (_, c) => c.toUpperCase());
}

function resolveValue(row, id) {
  if (!row || id == null) return undefined;
  if (row[id] !== undefined) return row[id];
  const snake = toSnake(id);
  if (row[snake] !== undefined) return row[snake];
  const camel = toCamel(id);
  if (row[camel] !== undefined) return row[camel];
  return undefined;
}

function resolveActions(row) {
  return (
    resolveValue(row, "actions") ||
    resolveValue(row, "action") ||
    {}
  );
}

function resolveColumns(columnOrder = [], columnDetails = []) {
  const detailMap = new Map(
    (columnDetails || []).map((col) => [col.id, col]),
  );

  const ordered = [...(columnOrder || [])]
    .filter((col) => col?.id != null)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  if (ordered.length) {
    return ordered.map((col) => {
      const detail =
        detailMap.get(col.id) ||
        detailMap.get(toSnake(col.id)) ||
        detailMap.get(toCamel(col.id)) ||
        {};
      return {
        id: col.id,
        label: detail.label || col.label || col.id,
        ...detail,
        id: col.id,
      };
    });
  }

  return (columnDetails || []).map((col) => ({
    id: col.id,
    label: col.label || col.id,
    ...col,
  }));
}

function formatStatusLabel(value) {
  if (value == null || value === "") return "—";
  const text = String(value).replace(/_/g, " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function statusTone(value) {
  const v = String(value || "").toLowerCase();
  if (["completed", "complete", "success", "succeeded", "passed"].includes(v)) {
    return "success";
  }
  if (["failed", "error", "rejected"].includes(v)) {
    return "danger";
  }
  if (["pending", "running", "in_progress", "processing", "queued"].includes(v)) {
    return "warning";
  }
  if (["warning", "at_risk", "partial"].includes(v)) {
    return "info";
  }
  return "neutral";
}

function StatusPill({ value }) {
  const tone = statusTone(value);
  return (
    <span className={`cliagent-status cliagent-status--${tone}`}>
      <span className="cliagent-status-dot" aria-hidden="true" />
      {formatStatusLabel(value)}
    </span>
  );
}

function resolveActionUrl(actions, keys) {
  for (const key of keys) {
    const value = actions?.[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
}

function ActionsCell({ row, onPreview }) {
  const [downloading, setDownloading] = useState(false);
  const actions = resolveActions(row);
  const downloadUrl = resolveActionUrl(actions, [
    "downloadUrl",
    "download_url",
    "download",
  ]);
  const previewUrl =
    resolveActionUrl(actions, ["previewUrl", "preview_url", "preview"]) ||
    downloadUrl;
  const canPreview = Boolean(actions.preview) && Boolean(previewUrl);
  const canDownload = Boolean(actions.download) && Boolean(downloadUrl);

  const handleDownload = async () => {
    if (!canDownload || downloading) return;
    const nameFromPath =
      String(downloadUrl).split("/").filter(Boolean).pop()?.split("?")[0] ||
      "download";
    const fileName =
      row?.file_name || row?.fileName || row?.name || nameFromPath;
    try {
      setDownloading(true);
      await openCliDownloadUrl(downloadUrl, fileName);
    } catch {
      // openCliDownloadUrl already shows showAlert
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="cliagent-table-actions">
      <Tooltip title={canPreview ? "Preview" : "Preview unavailable"} arrow>
        <span>
          <IconButton
            className="cliagent-action-btn"
            size="small"
            disabled={!canPreview}
            aria-label="Preview"
            onClick={() => canPreview && onPreview?.(row, previewUrl)}
          >
            <Eye size={16} strokeWidth={2} />
          </IconButton>
        </span>
      </Tooltip>
      <Tooltip
        title={
          downloading
            ? "Downloading…"
            : canDownload
              ? "Download"
              : "Download unavailable"
        }
        arrow
      >
        <span>
          <IconButton
            className="cliagent-action-btn"
            size="small"
            disabled={!canDownload || downloading}
            aria-label="Download"
            onClick={handleDownload}
          >
            {downloading ? (
              <LoaderCircle
                size={16}
                strokeWidth={2}
                className="cliagent-action-spin"
              />
            ) : (
              <Download size={16} strokeWidth={2} />
            )}
          </IconButton>
        </span>
      </Tooltip>
    </div>
  );
}

function CellContent({
  column,
  row,
  columnIndex,
  onPreview,
  onRunIdClick,
}) {
  if (ACTIONS_IDS.has(String(column.id).toLowerCase())) {
    return <ActionsCell row={row} onPreview={onPreview} />;
  }

  const value = resolveValue(row, column.id);

  if (STATUS_IDS.has(String(column.id).toLowerCase())) {
    return <StatusPill value={value} />;
  }

  const text = value == null || value === "" ? "—" : String(value);
  const className =
    columnIndex === 0 ? "cliagent-table-primary" : "cliagent-table-meta";

  if (isRunIdColumn(column) && text !== "—" && onRunIdClick) {
    return (
      <button
        type="button"
        className={`cliagent-run-id-link ${className}`}
        title={`Open run ${text}`}
        onClick={() => onRunIdClick(text, row)}
      >
        {text}
      </button>
    );
  }

  return (
    <span className={className} title={text}>
      {text}
    </span>
  );
}


export default function CliDataTable({
  title,
  subtitle,
  badge,
  tableData,
  columnOrder: columnOrderProp,
  columnDetails: columnDetailsProp,
  data: dataProp,
  maxVisibleColumns = MAX_VISIBLE_COLS,
  rowsPerPageOptions = [5, 10, 25],
  defaultRowsPerPage = DEFAULT_ROWS_PER_PAGE,
  onPreview,
  onRunIdClick,
  emptyMessage = "No records found",
  error,
}) {
  const columnOrder = tableData?.columnOrder ?? columnOrderProp ?? [];
  const columnDetails = tableData?.columnDetails ?? columnDetailsProp ?? [];
  const rows = tableData?.data ?? dataProp ?? EMPTY_ROWS;

  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(defaultRowsPerPage);

  const columns = useMemo(
    () => resolveColumns(columnOrder, columnDetails),
    [columnOrder, columnDetails],
  );

  useEffect(() => {
    setPage(0);
  }, [rows.length, rowsPerPage]);

  useEffect(() => {
    const maxPage = Math.max(0, Math.ceil(rows.length / rowsPerPage) - 1);
    if (page > maxPage) setPage(maxPage);
  }, [page, rows.length, rowsPerPage]);

  const pagedRows = useMemo(() => {
    const start = page * rowsPerPage;
    return rows.slice(start, start + rowsPerPage);
  }, [rows, page, rowsPerPage]);

  const resolvedBadge =
    badge ??
    (rows.length
      ? `${rows.length} executed`
      : undefined);

  const tableMinWidth =
    columns.length > maxVisibleColumns
      ? `${(columns.length / maxVisibleColumns) * 100}%`
      : "100%";

  if (!columns.length && !error) return null;

  return (
    <section className="cliagent-table" aria-label={title || "Data table"}>
      {(title || subtitle || (!error && resolvedBadge)) && (
        <div className="cliagent-table-head">
          <div className="cliagent-min-w-0">
            {title ? (
              <div className="cliagent-table-title">{title}</div>
            ) : null}
            {subtitle ? (
              <div className="cliagent-table-subtitle">{subtitle}</div>
            ) : null}
          </div>
          {!error && resolvedBadge ? (
            <span className="cliagent-table-badge">{resolvedBadge} </span>
          ) : null}
        </div>
      )}

      {error ? (
        <Typography
          className="cliagent-table-error"
          sx={{ color: "error.main" }}
        >
          {typeof error === "string" ? error : "Failed to load Table"}
        </Typography>
      ) : (
        <>
          <TableContainer className="cliagent-table-scroll">
            <Table
              className="cliagent-table-grid"
              style={{
                minWidth: tableMinWidth,
                "--cliagent-col-count": columns.length,
                "--cliagent-max-visible-cols": maxVisibleColumns,
              }}
              aria-label={title || "Data table"}
            >
              <TableHead>
                <TableRow className="cliagent-table-header-row">
                  {columns.map((col) => (
                    <TableCell
                      key={col.id}
                      className="cliagent-table-th"
                      style={{
                        width: `${100 / Math.min(columns.length, maxVisibleColumns)}%`,
                        minWidth: ACTIONS_IDS.has(String(col.id).toLowerCase())
                          ? 96
                          : 120,
                      }}
                    >
                      {col.label}
                    </TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.length === 0 ? (
                  <TableRow>
                    <TableCell
                      className="cliagent-table-empty"
                      colSpan={columns.length}
                    >
                      {emptyMessage}
                    </TableCell>
                  </TableRow>
                ) : (
                  pagedRows.map((row, rowIndex) => (
                    <TableRow
                      key={
                        row.id ?? row.run_id ?? row.runId ?? `${page}-${rowIndex}`
                      }
                      className="cliagent-table-row"
                    >
                      {columns.map((col, colIndex) => (
                        <TableCell key={col.id} className="cliagent-table-td">
                          <CellContent
                            column={col}
                            row={row}
                            columnIndex={colIndex}
                            onPreview={onPreview}
                            onRunIdClick={onRunIdClick}
                          />
                        </TableCell>
                      ))}
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </TableContainer>

          {rows.length > 0 ? (
            <TablePagination
              component="div"
              className="cliagent-table-pagination"
              count={rows.length}
              page={page}
              onPageChange={(_, nextPage) => setPage(nextPage)}
              rowsPerPage={rowsPerPage}
              onRowsPerPageChange={(event) => {
                setRowsPerPage(parseInt(event.target.value, 10));
                setPage(0);
              }}
              rowsPerPageOptions={rowsPerPageOptions}
              labelRowsPerPage="Rows"
            />
          ) : null}
        </>
      )}
    </section>
  );
}
