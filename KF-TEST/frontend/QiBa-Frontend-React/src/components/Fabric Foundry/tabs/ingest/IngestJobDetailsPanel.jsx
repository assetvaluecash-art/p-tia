import React, { useEffect, useRef, useState } from "react";
import { showAlert } from "../../../../common/AlertMessage";
import {
  documentNatureLabel,
  decorateJobStages,
  jobStatusChipClass,
  jobStatusLabel,
  reviewPolicyLabel,
} from "../../ingestStudioConstants";
import {
  applyIngestionJobEvent,
  cancelIngestionJob,
  getIngestionJob,
  resumeIngestionJob,
  streamIngestionJobEvents,
} from "../../fabricFoundryService";
import IngestPipelineTimeline from "./IngestPipelineTimeline";

const TERMINAL_JOB_STATUSES = new Set([
  "COMPLETED",
  "COMPLETED_WITH_REVIEW_PENDING",
  "FAILED",
  "CANCELLED",
  "CANCELED",
  "STOPPED",
]);

const RESUMABLE_STATUSES = new Set(["CANCELLED", "CANCELED", "STOPPED", "FAILED"]);

function isResumableStatus(status) {
  const value = String(status || "")
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "_");
  return RESUMABLE_STATUSES.has(value);
}

function presentJob(job) {
  if (!job) return job;
  return { ...job, stages: decorateJobStages(job.stages || []) };
}

function pendingReviewCount(job) {
  const raw = job?.pending_review_count ?? job?.hitl_summary?.pending_decisions ?? 0;
  const count = Number(raw);
  return Number.isFinite(count) ? count : 0;
}

export default function IngestJobDetailsPanel({
  jobId,
  seedJob = null,
  onOpenHitl,
  preview = false,
  showSummary = true,
  refreshKey = 0,
  onViewProgress,
  onCancelIngestion,
  cancelling = false,
}) {
  const [job, setJob] = useState(null);
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);
  const resumedRef = useRef(false);
  const [resumeHidden, setResumeHidden] = useState(false);

  useEffect(() => {
    resumedRef.current = false;
    setResumeHidden(false);
  }, [jobId]);

  useEffect(() => {
    if (!jobId) return undefined;
    const controller = new AbortController();
    let stopped = false;
    let lastEventId = "";

    async function watch() {
      setLoading(true);
      let latest = null;
      try {
        latest = presentJob(await getIngestionJob(jobId));
        if (stopped) return;
        if (resumedRef.current) latest = { ...latest, status: "RUNNING" };
        setJob(latest);
      } catch (e) {
        if (!stopped) {
          showAlert(e.message || "Failed to load job", "error");
          setJob(null);
        }
        return;
      } finally {
        if (!stopped) setLoading(false);
      }

      let status = String(latest?.status || "").toUpperCase();
      const loadedStatus = status;
      while (!stopped && !TERMINAL_JOB_STATUSES.has(status)) {
        try {
          await streamIngestionJobEvents(jobId, {
            lastEventId,
            signal: controller.signal,
            onEvent: (event) => {
              if (event?.id) lastEventId = event.id;
              const previous = latest;
              latest = presentJob(applyIngestionJobEvent(latest, event));
              if (!resumedRef.current && isResumableStatus(loadedStatus)) {
                latest = { ...latest, status: loadedStatus };
              }
              if (latest.pending_review_count == null && previous?.pending_review_count != null) {
                latest.pending_review_count = previous.pending_review_count;
              }
              if (!latest.hitl_summary && previous?.hitl_summary) {
                latest.hitl_summary = previous.hitl_summary;
              }
              status = String(latest?.status || "").toUpperCase();
              setJob(latest);
              if (TERMINAL_JOB_STATUSES.has(status)) controller.abort();
            },
          });
        } catch (e) {
          if (stopped) return;
          if (e?.name === "AbortError") break;
          if ([401, 403, 404].includes(e?.status)) {
            showAlert(e.message || "Failed to load job progress", "error");
            return;
          }
        }
        status = String(latest?.status || loadedStatus).toUpperCase();
        if (stopped || TERMINAL_JOB_STATUSES.has(status)) break;
        await new Promise((resolve) => {
          waitTimer = setTimeout(resolve, 2000);
        });
      }

      if (
        !stopped &&
        String(latest?.status || "").toUpperCase() === "COMPLETED_WITH_REVIEW_PENDING" &&
        pendingReviewCount(latest) === 0 &&
        loadedStatus !== "COMPLETED_WITH_REVIEW_PENDING"
      ) {
        try {
          const snapshot = presentJob(await getIngestionJob(jobId));
          if (stopped) return;
          latest = {
            ...latest,
            ...snapshot,
            job_id: latest.job_id || snapshot.job_id,
            pending_review_count:
              pendingReviewCount(snapshot) || pendingReviewCount(latest),
            hitl_summary: snapshot.hitl_summary || latest.hitl_summary,
          };
          setJob(latest);
        } catch {
          setJob(latest);
        }
      }
    }

    let waitTimer;
    watch();
    return () => {
      stopped = true;
      clearTimeout(waitTimer);
      controller.abort();
    };
  }, [jobId, seedJob, refreshKey, reloadToken]);

  const summary = job?.hitl_summary || {};
  const pendingReviews = pendingReviewCount(job);
  const hitlCounts = {
    pending: pendingReviews,
    approved: summary.approved_decisions ?? 0,
    rejected: summary.rejected_decisions ?? 0,
    unresolved: summary.unresolved_decisions ?? 0,
  };
  const jobIdValue = job?.job_id ?? job?.id ?? jobId;
  const jobStatus = String(job?.status || seedJob?.status || seedJob?.job_status || "")
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "_");
  const showHitlQueue =
    jobStatus === "COMPLETED_WITH_REVIEW_PENDING" || pendingReviews > 0;
  const cancelled = jobStatus === "CANCELLED" || jobStatus === "CANCELED";
  const canResume =
    !resumeHidden &&
    (isResumableStatus(job?.status) ||
      isResumableStatus(seedJob?.status) ||
      isResumableStatus(seedJob?.job_status));

  const storesEntered = (job?.stages || []).some(
    (s) =>
      s.stage_id === "stores.write" &&
      ["RUNNING", "SUCCEEDED", "FAILED"].includes(s.status)
  );

  const handleCancel = async () => {
    if (!job?.cancel_available) return;
    setActing(true);
    try {
      const res = await cancelIngestionJob(job.job_id);
      showAlert(res.message || "Cancellation accepted", "success");
      setReloadToken((token) => token + 1);
    } catch (e) {
      showAlert(e?.data?.message || e.message || "Cancel failed", "error");
    } finally {
      setActing(false);
    }
  };

  const handleResume = async () => {
    if (!canResume || jobIdValue == null || jobIdValue === "") return;
    setActing(true);
    try {
      const res = await resumeIngestionJob(jobIdValue, "User resumed from UI");
      showAlert(res.message || "Resume accepted", "success");
      resumedRef.current = true;
      setResumeHidden(true);
      setJob((current) => (current ? { ...current, status: "RUNNING" } : current));
      setReloadToken((token) => token + 1);
    } catch (e) {
      showAlert(e?.data?.message || e.message || "Resume failed", "error");
    } finally {
      setActing(false);
    }
  };

  if (loading) return <div className="ff-loading">Loading job details…</div>;
  if (!job) {
    return (
      <div className="ff-card">
        <p>Job not found. Use the breadcrumbs above to return to Ingest Studio.</p>
      </div>
    );
  }

  const showDetailsCard = preview || showSummary;

  return (
    <div className={preview ? "ff-ingest-side-card" : "ff-ingest-details"}>
      {showDetailsCard ? (
      <div className="ff-card ff-ingest-detail-summary">
        <div className="ff-card-head-row">
          <div>
            <span className="ff-cap-panel-kicker">Job details</span>
            <h2>{job.job_id}</h2>
            <p className="ff-card-intro" style={{ marginBottom: 0 }}>
              Run {job.run_id} · Batch {job.ingestion_batch_id}
            </p>
          </div>
          <div className="ff-panel-toolbar">
            {!preview && canResume ? (
              <button
                type="button"
                className="ff-btn ff-btn-primary"
                disabled={acting}
                onClick={handleResume}
              >
                {acting ? "Resuming…" : "Resume job"}
              </button>
            ) : null}
            <span className={`ff-chip ${jobStatusChipClass(job.status)}`}>
              {jobStatusLabel(job.status)}
            </span>
          </div>
        </div>

        <div className="ff-ingest-progress-bar" aria-hidden>
          <div
            className="ff-ingest-progress-bar-fill"
            style={{ width: `${job.progress_pct ?? 0}%` }}
          />
        </div>
        <p className="ff-muted-note" style={{ marginTop: 6 }}>
          {job.progress_pct ?? 0}% · current stage{" "}
          <strong>
            {(job.stages || []).find((s) => s.stage_id === job.current_stage_id)
              ?.display_name ||
              job.current_stage_id ||
              "—"}
          </strong>
        </p>

        <div className="ff-ingest-meta-grid">
          <div>
            <strong>Customer / tenant</strong>
            <span>
              {job.customer_id} · {job.tenant_id}
            </span>
          </div>
          <div>
            <strong>Domain / product line</strong>
            <span>
              {job.domain_name || job.domain_id} ·{" "}
              {job.product_line_name || job.product_line_id}
            </span>
          </div>
          <div>
            <strong>Frozen ontology</strong>
            <span>
              {job.customer_ontology_id} v{job.customer_ontology_version}
            </span>
          </div>
          <div>
            <strong>Canonical / policy</strong>
            <span>
              {job.canonical_ontology_id} {job.canonical_ontology_version} ·{" "}
              {job.extraction_policy_version || "—"}
            </span>
          </div>
          <div>
            <strong>Document nature</strong>
            <span>{documentNatureLabel(job.document_nature)}</span>
          </div>
          <div>
            <strong>Review policy</strong>
            <span>{reviewPolicyLabel(job.hitl_mode)}</span>
          </div>
          <div>
            <strong>Submitted</strong>
            <span>
              {job.submitted_by} ·{" "}
              {job.submitted_at
                ? new Date(job.submitted_at).toLocaleString()
                : "—"}
            </span>
          </div>
          <div>
            <strong>Tags / projects</strong>
            <span>
              {(job.context_tags || []).join(", ") || "—"}
              {(job.project_ids || []).length
                ? ` · ${(job.project_ids || []).join(", ")}`
                : ""}
            </span>
          </div>
        </div>

        <div className="ff-ingest-hitl-counts">
          <span className="ff-chip ff-chip-amber">
            HITL pending {pendingReviews}
          </span>
          <span className="ff-chip ff-chip-green">
            Approved {hitlCounts.approved}
          </span>
          <span className="ff-chip ff-chip-gray">
            Rejected {hitlCounts.rejected}
          </span>
          <span className="ff-chip ff-chip-blue">
            Unresolved {hitlCounts.unresolved}
          </span>
          {job.warning_count > 0 ? (
            <span className="ff-chip ff-chip-amber">
              Warnings {job.warning_count}
            </span>
          ) : null}
        </div>
        {jobStatus === "COMPLETED_WITH_REVIEW_PENDING" ? (
          <p className="ff-muted-note">
            The run finished and {pendingReviews} review
            {pendingReviews === 1 ? " is" : "s are"} still open.
          </p>
        ) : null}

        {(storesEntered || pendingReviews > 0) && !job.cancel_available ? (
          <p className="ff-muted-note ff-cancel-boundary-note">
            Cancel is unavailable after publishing starts (Stage 14). Pending
            HITL withdrawal is a separate audited action.
          </p>
        ) : null}

        {preview ? (
          <div className="ff-btn-row ff-ingest-side-actions">
            <button
              type="button"
              className="ff-btn ff-btn-primary"
              onClick={onViewProgress}
              disabled={cancelling}
            >
              <span className="ff-btn-spinner" aria-hidden />
              View progress
            </button>
            {showHitlQueue ? (
              <button
                type="button"
                className="ff-btn ff-btn-primary"
                onClick={() => onOpenHitl(job)}
                disabled={cancelling}
              >
                {pendingReviews > 0
                  ? `Open HITL queue (${pendingReviews})`
                  : "Open HITL queue"}
              </button>
            ) : null}
            <button
              type="button"
              className="ff-btn ff-btn-ghost ff-btn-cancel"
              onClick={onCancelIngestion}
              disabled={cancelling || cancelled}
            >
              {cancelling ? "Cancelling…" : "Cancel ingestion"}
            </button>
          </div>
        ) : (
          <div className="ff-btn-row">
            {(job.cancel_available || showHitlQueue) ? (
              <button
                type="button"
                className="ff-btn ff-btn-ghost ff-btn-cancel"
                disabled={acting || !job.cancel_available}
                onClick={handleCancel}
              >
                Cancel ingestion
              </button>
            ) : null}
            {showHitlQueue ? (
              <button
                type="button"
                className="ff-btn ff-btn-primary"
                onClick={() => onOpenHitl(job)}
              >
                {pendingReviews > 0
                  ? `Open HITL queue (${pendingReviews})`
                  : "Open HITL queue"}
              </button>
            ) : null}
          </div>
        )}
      </div>
      ) : null}

      {preview ? null : (
      <div className="ff-card ff-pipeline-card">
        <span className="ff-cap-panel-kicker">Pipeline</span>
        <h2>Stage timeline</h2>
        <p className="ff-card-intro">
          Four chapters, 15 stable stages. Click a chapter above to inspect its
          stages below. Skipped stages keep a reason — never shown as success
          for work that did not run.
        </p>
        <IngestPipelineTimeline
          stages={job.stages || []}
          currentStageId={job.current_stage_id}
          partialWriteSummary={job.partial_write_summary || {}}
        />
      </div>
      )}
    </div>
  );
}
