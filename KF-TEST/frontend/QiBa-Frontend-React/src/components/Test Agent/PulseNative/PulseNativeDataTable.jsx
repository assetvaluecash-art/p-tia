import React, { useEffect, useMemo, useState } from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TablePagination,
} from "@mui/material";

const MAX_VISIBLE_COLS = 8;
const DEFAULT_ROWS_PER_PAGE = 5;
const EMPTY_ROWS = [];
const STATUS_IDS = new Set(["status"]);

function normalizeColumnKey(value = "") {
  return String(value)
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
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

function resolveColumns(columnOrder = [], columnDetails = []) {
  const detailMap = new Map(
    (columnDetails || []).map((col) => [col.id, col])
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
  const text = String(value).replace(/[_-]+/g, " ").toLowerCase();
  return text.replace(/\b\w/g, (char) => char.toUpperCase());
}

function statusTone(value) {
  const v = String(value || "").toLowerCase();
  if (["completed", "complete", "success", "succeeded", "passed"].includes(v)) {
    return "success";
  }
  if (["failed", "error", "rejected", "broken", "aborted"].includes(v)) {
    return "danger";
  }
  if (["running", "in_progress", "processing"].includes(v)) {
    return "info";
  }
  if (["pending", "queued", "stopped", "retrying", "skipped", "warning"].includes(v)) {
    return "warning";
  }
  return "";
}

function isDateColumn(column) {
  const id = normalizeColumnKey(column?.id);
  const label = normalizeColumnKey(column?.label);
  return id.endsWith("_at") || label.endsWith("_at") || id === "started" || label === "started";
}

function formatDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleString("en-GB", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function formatCellText(column, value) {
  if (value == null || value === "") return "—";
  if (isDateColumn(column)) {
    const formatted = formatDate(value);
    if (formatted) return formatted;
  }
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function StatusPill({ value }) {
  const tone = statusTone(value);
  return (
    <span className={`pulsenative-status${tone ? ` pulsenative-status--${tone}` : ""}`}>
      <span className="pulsenative-status-dot" aria-hidden="true" />
      {formatStatusLabel(value)}
    </span>
  );
}

function CellContent({ column, row, columnIndex }) {
  const value = resolveValue(row, column.id);

  if (STATUS_IDS.has(normalizeColumnKey(column.id))) {
    return <StatusPill value={value} />;
  }

  const text = formatCellText(column, value);
  const className =
    columnIndex === 0 ? "pulsenative-table-primary" : "pulsenative-table-meta";

  return (
    <span className={className} title={text}>
      {text}
    </span>
  );
}

export default function PulseNativeDataTable({
  title,
  subtitle,
  badge,
  tableData,
  maxVisibleColumns = MAX_VISIBLE_COLS,
  rowsPerPageOptions = [5, 10, 25],
  defaultRowsPerPage = DEFAULT_ROWS_PER_PAGE,
  emptyMessage = "No runs found.",
  error,
}) {
  const columnOrder = tableData?.columnOrder ?? [];
  const columnDetails = tableData?.columnDetails ?? [];
  const rows = tableData?.data ?? EMPTY_ROWS;

  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(defaultRowsPerPage);

  const columns = useMemo(
    () => resolveColumns(columnOrder, columnDetails),
    [columnOrder, columnDetails]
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
    (Number.isFinite(Number(tableData?.total))
      ? String(tableData.total)
      : rows.length
        ? String(rows.length)
        : undefined);

  const tableMinWidth =
    columns.length > maxVisibleColumns
      ? `${(columns.length / maxVisibleColumns) * 100}%`
      : "100%";

  const columnCount = Math.max(columns.length, 1);

  return (
    <section className="pulsenative-table" aria-label={title || "Runs"}>
      {(title || subtitle || (!error && resolvedBadge != null && resolvedBadge !== "")) && (
        <div className="pulsenative-table-head">
          <div className="pulsenative-min-w-0">
            {title ? <h2 className="pulsenative-table-title">{title}</h2> : null}
            {subtitle ? <p className="pulsenative-table-subtitle">{subtitle}</p> : null}
          </div>
          {!error && resolvedBadge != null && resolvedBadge !== "" ? (
            <span className="pulsenative-table-badge">{resolvedBadge}</span>
          ) : null}
        </div>
      )}

      {error ? (
        <p className="pulsenative-table-error pulsenative-projects-status--error">{error}</p>
      ) : (
        <>
          <TableContainer className="pulsenative-table-scroll">
            <Table
              className="pulsenative-table-grid"
              style={{
                minWidth: tableMinWidth,
                "--pulsenative-col-count": columns.length,
                "--pulsenative-max-visible-cols": maxVisibleColumns,
              }}
              aria-label={title || "Runs"}
            >
              <TableHead>
                <TableRow className="pulsenative-table-header-row">
                  {columns.map((col) => (
                    <TableCell
                      key={col.id}
                      className="pulsenative-table-th"
                      style={{
                        width: `${100 / Math.min(columns.length, maxVisibleColumns)}%`,
                        minWidth: 120,
                      }}
                    >
                      {col.label}
                    </TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.length === 0 || columns.length === 0 ? (
                  <TableRow>
                    <TableCell className="pulsenative-table-empty" colSpan={columnCount}>
                      {emptyMessage}
                    </TableCell>
                  </TableRow>
                ) : (
                  pagedRows.map((row, rowIndex) => (
                    <TableRow
                      key={row.id ?? row.run_id ?? row.runId ?? `${page}-${rowIndex}`}
                      className="pulsenative-table-row"
                    >
                      {columns.map((col, colIndex) => (
                        <TableCell key={col.id} className="pulsenative-table-td">
                          <CellContent
                            column={col}
                            row={row}
                            columnIndex={colIndex}
                          />
                        </TableCell>
                      ))}
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </TableContainer>

          {rows.length > 0 && columns.length > 0 ? (
            <TablePagination
              component="div"
              className="pulsenative-table-pagination"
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
