import React, { useCallback, useMemo, useState } from "react";
import Box from "@mui/material/Box";
import CircularProgress from "@mui/material/CircularProgress";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import CancelOutlinedIcon from "@mui/icons-material/CancelOutlined";
import DownloadOutlinedIcon from "@mui/icons-material/DownloadOutlined";
import ReplayOutlinedIcon from "@mui/icons-material/ReplayOutlined";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import { DataGrid } from "@mui/x-data-grid";
import { showAlert } from "../../../../common/AlertMessage";
import { downloadIngestionReport } from "../../fabricFoundryService";
import {
  jobStatusChipClass,
  jobStatusLabel,
  stageDisplayName,
} from "../../ingestStudioConstants";

function StatusChip({ status }) {
  return (
    <span className={`ff-chip ${jobStatusChipClass(status)}`}>
      {jobStatusLabel(status)}
    </span>
  );
}

function isCompletedJob(status) {
  return status === "COMPLETED" || status === "COMPLETED_WITH_REVIEW_PENDING";
}

function isResumableJob(status) {
  const value = String(status || "").trim().toUpperCase();
  return value === "CANCELLED" || value === "CANCELED" || value === "STOPPED" || value === "FAILED";
}

function progressValue(job) {
  const raw = job?.progress_pct ?? job?.progress?.progress_pct;
  if (raw != null && raw !== "") {
    const count = Number(raw);
    if (Number.isFinite(count)) return Math.min(100, Math.max(0, count));
  }
  const status = String(job?.status || "").toUpperCase();
  if (status === "COMPLETED" || status === "COMPLETED_WITH_REVIEW_PENDING") return 100;
  return 0;
}

function hitlPendingCount(job) {
  const raw = job?.pending_review_count ?? job?.hitl_summary?.pending_decisions;
  if (raw == null || raw === "") return 0;
  const count = Number(raw);
  return Number.isFinite(count) ? count : 0;
}

function hasOpenHitlQueue(job) {
  return (
    hitlPendingCount(job) > 0 ||
    job?.status === "COMPLETED_WITH_REVIEW_PENDING"
  );
}

function currentStageLabel(job) {
  const running = (job?.stages || []).find(
    (stage) => String(stage?.status || "").toUpperCase() === "RUNNING"
  );
  if (running?.display_name) return running.display_name;
  return stageDisplayName(running?.stage_id || job?.current_stage_id);
}

function progressPctTone(value, status) {
  const jobStatus = String(status || "").trim().toUpperCase();
  if (jobStatus === "CANCELLED" || jobStatus === "CANCELED" || jobStatus === "STOPPED") {
    return "cancelled";
  }
  if (value >= 100) return "pct-100";
  if (value >= 75) return "pct-75";
  if (value >= 50) return "pct-50";
  if (value >= 25) return "pct-25";
  return "pct-0";
}

export default function IngestJobListPanel({
  jobs,
  loading,
  onOpenJob,
  onOpenHitl,
  onCancelJob,
  onResumeJob,
}) {
  const [downloadingId, setDownloadingId] = useState("");

  const handleDownloadReport = useCallback(async (jobId) => {
    if (!jobId || downloadingId) return;
    setDownloadingId(jobId);
    try {
      await downloadIngestionReport(jobId);
    } catch (e) {
      showAlert(e.message || "Failed to download report", "error");
    } finally {
      setDownloadingId("");
    }
  }, [downloadingId]);

  const rows = useMemo(
    () =>
      (jobs || []).map((job) => ({
        id: job.job_id,
        job_id: job.job_id,
        submitted_at: job.submitted_at || "",
        submitted_by: job.submitted_by || "",
        domain: job.domain_name || job.domain_id || "—",
        product_line: job.product_line_name || job.product_line_id || "—",
        stage: currentStageLabel(job),
        progress_pct: progressValue(job),
        status: job.status || "",
        pending_review_count: hitlPendingCount(job),
        queue_position: job.queue_position,
        queue_reason: job.queue_reason,
        raw: job,
      })),
    [jobs]
  );

  const columns = useMemo(
    () => [
      {
        field: "job_id",
        headerName: "Job",
        flex: 1.4,
        minWidth: 150,
        align: "left",
        headerAlign: "left",
        renderCell: (params) => (
          <Box sx={{ py: 0.5, lineHeight: 1.35 }}>
            <Box sx={{ fontSize: 12, fontWeight: 650 }}>{params.row.job_id}</Box>
            <Box sx={{ fontSize: 11, color: "text.secondary" }}>
              {params.row.submitted_at
                ? new Date(params.row.submitted_at).toLocaleString()
                : "—"}
              {params.row.submitted_by ? ` · ${params.row.submitted_by}` : ""}
            </Box>
          </Box>
        ),
      },
      {
        field: "domain",
        headerName: "Domain",
        flex: 1,
        minWidth: 140,
        align: "left",
        headerAlign: "left",
        renderCell: (params) => (
          <Box sx={{ py: 0.5, lineHeight: 1.35 }}>
            <Box sx={{ fontSize: 12, fontWeight: 600 }}>{params.row.domain}</Box>
            <Box sx={{ fontSize: 11, color: "text.secondary" }}>
              {params.row.product_line}
            </Box>
          </Box>
        ),
      },
      {
        field: "product_line",
        headerName: "Product line",
        flex: 0.9,
        minWidth: 120,
      },
      {
        field: "stage",
        headerName: "Stage",
        flex: 1.1,
        minWidth: 120,
        align: "left",
        headerAlign: "left",
        renderCell: (params) => (
          <Box sx={{ py: 0.5, lineHeight: 1.35 }}>
            <Box sx={{ fontSize: 12, fontWeight: 600 }}>{params.row.stage}</Box>
            {params.row.queue_position != null &&
            (params.row.status === "QUEUED" ||
              params.row.status === "SUBMITTED") ? (
              <Box sx={{ fontSize: 11, color: "text.secondary" }}>
                Queue #{params.row.queue_position}
                {params.row.queue_reason
                  ? ` · ${params.row.queue_reason}`
                  : ""}
              </Box>
            ) : null}
          </Box>
        ),
      },
      {
        field: "progress_pct",
        headerName: "Progress",
        width: 170,
        align: "center",
        headerAlign: "center",
        renderCell: (params) => {
          const value = Math.min(100, Math.max(0, Math.round(params.row.progress_pct || 0)));
          const tone = progressPctTone(value, params.row.status);
          return (
            <div className={`ff-ingest-table-progress is-${tone}`}>
              <div
                className={`ff-ingest-progress-bar ff-ingest-progress-bar--table${
                  tone === "cancelled" ? " is-cancelled" : ""
                }`}
                aria-label={`Progress ${value}%`}
              >
                <div
                  className={`ff-ingest-progress-bar-fill is-${tone}`}
                  style={{ width: `${value}%` }}
                />
              </div>
              <span className="ff-ingest-table-progress-pct">{value}%</span>
            </div>
          );
        },
      },
      {
        field: "status",
        headerName: "Status",
        width: 140,
        align: "left",
        headerAlign: "left",
        renderCell: (params) => <StatusChip status={params.row.status} />,
      },
      {
        field: "pending_review_count",
        headerName: "HITL",
        width: 136,
        align: "left",
        headerAlign: "left",
        renderCell: (params) => {
          if (!hasOpenHitlQueue(params.row)) return "—";
          const count = params.row.pending_review_count;
          return (
            <button
              type="button"
              className="ff-ingest-hitl-link"
              onClick={() => onOpenHitl(params.row.raw)}
            >
              {count > 0 ? `${count} pending` : "Open HITL queue"}
            </button>
          );
        },
      },
      {
        field: "report",
        headerName: "Report",
        width: 88,
        sortable: false,
        filterable: false,
        disableColumnMenu: true,
        align: "center",
        headerAlign: "center",
        renderCell: (params) => {
          const jobId = params.row.job_id;
          const isDownloading = downloadingId === jobId;
          return (
            <Tooltip title={isDownloading ? "Downloading report" : "Download report"}>
              <span>  
                <IconButton
                  size="medium"
                  aria-label="Download report"
                  disabled={isDownloading}
                  onClick={() => handleDownloadReport(jobId)}
                  sx={{ p: 0.75 }}
                >
                  {isDownloading ? (
                    <CircularProgress size={18} />
                  ) : (
                    <DownloadOutlinedIcon sx={{ fontSize: 22 }} />
                  )}
                </IconButton>
              </span>
            </Tooltip>
          );
        },
      },
      {
        field: "actions",
        headerName: "Actions",
        width: 168,
        sortable: false,
        filterable: false,
        disableColumnMenu: true,
        align: "left",
        headerAlign: "left",
        renderCell: (params) => {
          const completed = isCompletedJob(params.row.status);
          const viewLabel = completed ? "View Details" : "View Progress";
          const canCancel = !!params.row.raw?.cancel_available;
          const hitlOpen = hasOpenHitlQueue(params.row);
          const cancelDisabled = !canCancel;
          const cancelTitle = canCancel
            ? "Cancel ingestion"
            : hitlOpen
              ? "Cancel is unavailable after publishing starts (Stage 14). Pending HITL withdrawal is a separate audited action."
              : "Cancel ingestion";
          const canResume = isResumableJob(params.row.status);
          return (
            <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
              <Tooltip title={viewLabel}>
                <IconButton
                  size="medium"
                  aria-label={viewLabel}
                  onClick={() => onOpenJob(params.row.raw || params.row)}
                  sx={{ p: 0.75 }}
                >
                  <VisibilityOutlinedIcon sx={{ fontSize: 22 }} />
                </IconButton>
              </Tooltip>
              <Tooltip title={cancelTitle}>
                <span>
                  <IconButton
                    size="medium"
                    className="ff-ingest-action-cancel"
                    aria-label="Cancel ingestion"
                    disabled={cancelDisabled}
                    onClick={() => onCancelJob?.(params.row.raw)}
                    sx={{ p: 0.75 }}
                  >
                    <CancelOutlinedIcon sx={{ fontSize: 22 }} />
                  </IconButton>
                </span>
              </Tooltip>
              {canResume ? (
                <Tooltip title="Resume job">
                  <IconButton
                    size="medium"
                    aria-label="Resume job"
                    onClick={() => onResumeJob?.(params.row.raw)}
                    sx={{ p: 0.75 }}
                  >
                    <ReplayOutlinedIcon sx={{ fontSize: 22 }} />
                  </IconButton>
                </Tooltip>
              ) : null}
            </Box>
          );
        },
      },
    ],
    [downloadingId, handleDownloadReport, onCancelJob, onOpenHitl, onOpenJob, onResumeJob]
  );

  return (
    <div className="ff-card ff-ingest-jobs-card">
      <div className="ff-card-head-row">
        <h2>Ingestion jobs</h2>
      </div>

      <Box className="ff-ingest-datagrid-wrap" sx={{ width: "100%" }}>
        <DataGrid
          rows={rows}
          columns={columns}
          loading={loading && !rows.length}
          disableRowSelectionOnClick
          hideFooterSelectedRowCount
          autoHeight
          density="comfortable"
          pageSizeOptions={[5, 10, 25]}
          initialState={{
            pagination: { paginationModel: { pageSize: 5, page: 0 } },
            columns: {
              columnVisibilityModel: { product_line: false },
            },
          }}
          localeText={{
            noRowsLabel: "No ingest jobs yet — choose New Ingestion to start a run.",
          }}
          getRowHeight={() => "auto"}
          sx={{
            border: "1px solid #e5eff8",
            borderRadius: "12px",
            fontFamily: "inherit",
            backgroundColor: "#fff",
            "& .MuiDataGrid-columnHeaders": {
              backgroundColor: "#f7fbff",
              fontSize: 11,
              textTransform: "uppercase",
              letterSpacing: "0.04em",
              color: "#7a8ea3",
            },
            "& .MuiDataGrid-columnHeaderTitle": {
              fontWeight: 700,
            },
            "& .MuiDataGrid-columnHeader, & .MuiDataGrid-cell": {
              paddingLeft: "12px",
              paddingRight: "12px",
            },
            "& .MuiDataGrid-columnHeaderTitleContainer": {
              padding: 0,
            },
            "& .MuiDataGrid-cell": {
              fontSize: 12,
              display: "flex",
              alignItems: "center",
              justifyContent: "flex-start",
              py: 0.75,
            },
            "& .MuiDataGrid-overlayWrapper, & .MuiDataGrid-overlay": {
              pointerEvents: "none",
            },
            "& .MuiDataGrid-row:hover": {
              backgroundColor: "#f7fbff",
            },
            "& .MuiDataGrid-footerContainer": {
              borderTop: "1px solid #e5eff8",
              minHeight: 52,
              alignItems: "center",
            },
            "& .MuiDataGrid-footerContainer p": {
              margin: 0,
            },
            "& .MuiTablePagination-root": {
              fontSize: 12,
              overflow: "hidden",
            },
            "& .MuiTablePagination-toolbar": {
              minHeight: "52px !important",
              height: 52,
              alignItems: "center",
              paddingRight: 1,
            },
            "& .MuiTablePagination-selectLabel, & .MuiTablePagination-displayedRows": {
              margin: 0,
              lineHeight: "32px",
            },
            "& .MuiTablePagination-input": {
              marginTop: "0 !important",
              marginBottom: 0,
              marginLeft: 1,
              marginRight: 2,
            },
            "& .MuiTablePagination-select": {
              margin: 0,
              display: "flex",
              alignItems: "center",
            },
            "& .MuiTablePagination-actions": {
              marginLeft: 1,
              display: "flex",
              alignItems: "center",
            },
          }}
        />
      </Box>
    </div>
  );
}
