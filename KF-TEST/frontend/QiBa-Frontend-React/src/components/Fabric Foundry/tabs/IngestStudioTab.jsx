import React, { useCallback, useEffect, useRef, useState } from "react";
import Breadcrumbs from "@mui/material/Breadcrumbs";
import Link from "@mui/material/Link";
import Typography from "@mui/material/Typography";
import NavigateNextIcon from "@mui/icons-material/NavigateNext";
import AddIcon from "@mui/icons-material/Add";
import { showAlert } from "../../../common/AlertMessage";
import {
  cancelIngestionJob,
  listIngestionJobs,
  resumeIngestionJob,
} from "../fabricFoundryService";
import HitlReviewPanel from "./ingest/HitlReviewPanel";
import IngestJobDetailsPanel from "./ingest/IngestJobDetailsPanel";
import IngestJobListPanel from "./ingest/IngestJobListPanel";
import IngestSubmitPanel from "./ingest/IngestSubmitPanel";

function pendingReviewCountFromJob(job) {
  const raw = job?.pending_review_count ?? job?.hitl_summary?.pending_decisions;
  if (raw == null || raw === "") return null;
  const count = Number(raw);
  return Number.isFinite(count) ? count : null;
}

function mergeListedJobs(list, previous = []) {
  const prevById = new Map(
    (previous || []).map((job) => [String(job.job_id), job])
  );
  return list.map((job) => {
    const prev = prevById.get(String(job.job_id));
    if (!prev) return job;
    return {
      ...job,
      progress_pct: job.progress_pct ?? job.progress?.progress_pct ?? prev.progress_pct,
      current_stage_id: job.current_stage_id ?? prev.current_stage_id,
      stages: job.stages?.length ? job.stages : prev.stages,
      phase: job.phase ?? prev.phase,
      cancel_available: job.cancel_available ?? prev.cancel_available,
      pending_review_count:
        pendingReviewCountFromJob(job) ??
        pendingReviewCountFromJob(prev) ??
        job.pending_review_count,
      hitl_summary: job.hitl_summary || prev.hitl_summary,
    };
  });
}

/**
 * Landing is Ingest History. New Ingestion opens the scope form.
 * After submit, the form fades and job details sit beside it until
 * View progress opens the full job page. Leaving that page returns here.
 */
export default function IngestStudioTab({ customerId, customerName }) {
  const [view, setView] = useState("history"); // history | submit | job | hitl
  const [jobs, setJobs] = useState([]);
  const [loadingJobs, setLoadingJobs] = useState(false);
  const [selectedJobId, setSelectedJobId] = useState("");
  const [selectedJob, setSelectedJob] = useState(null);
  const [submittedJobId, setSubmittedJobId] = useState("");
  const [cancelling, setCancelling] = useState(false);
  const [previewRefresh, setPreviewRefresh] = useState(0);
  const [hitlScope, setHitlScope] = useState(null);
  const [hitlLabel, setHitlLabel] = useState("");
  const [showJobSummary, setShowJobSummary] = useState(true);
  const jobsRef = useRef([]);

  useEffect(() => {
    jobsRef.current = jobs;
  }, [jobs]);

  const refreshJobs = useCallback(async (options = {}) => {
    const silent = options?.silent === true;
    if (!customerId) {
      setJobs([]);
      return;
    }
    const hasRows = jobsRef.current.length > 0;
    if (!silent && !hasRows) setLoadingJobs(true);
    try {
      const res = await listIngestionJobs(customerId);
      const list = (Array.isArray(res)
        ? res
        : res?.jobs || res?.items || res?.data || []
      ).map((job) => ({
        ...job,
        job_id: String(job.job_id ?? job.id ?? ""),
      }));
      setJobs(mergeListedJobs(list, jobsRef.current));
    } catch (e) {
      if (!silent) showAlert(e.message || "Failed to load ingestion jobs", "error");
      if (!silent && !hasRows) setJobs([]);
    } finally {
      if (!silent) setLoadingJobs(false);
    }
  }, [customerId]);

  useEffect(() => {
    setView("history");
    setSelectedJobId("");
    setSelectedJob(null);
    setSubmittedJobId("");
    setHitlScope(null);
    setShowJobSummary(true);
  }, [customerId]);

  useEffect(() => {
    if (view === "history") {
      refreshJobs({ silent: jobsRef.current.length > 0 });
    }
  }, [view, refreshJobs]);

  const goHistory = () => {
    setHitlScope(null);
    setSelectedJobId("");
    setSelectedJob(null);
    setSubmittedJobId("");
    setView("history");
  };

  const goNewIngestion = () => {
    setHitlScope(null);
    setSelectedJobId("");
    setSelectedJob(null);
    setSubmittedJobId("");
    setView("submit");
  };

  const openJob = (jobOrId, { showSummary = true } = {}) => {
    const row =
      jobOrId && typeof jobOrId === "object"
        ? jobOrId
        : jobs.find((job) => String(job.job_id) === String(jobOrId)) || null;
    const jobId = row?.job_id || jobOrId;
    setSelectedJob(row);
    setSelectedJobId(jobId);
    setShowJobSummary(showSummary);
    setHitlScope(null);
    setView("job");
  };

  const openHitl = (job) => {
    setHitlScope({
      ingestion_batch_id: job.ingestion_batch_id,
      domain_id: job.domain_id || job.domain,
      product_line_id: job.product_line_id,
    });
    setHitlLabel(
      `${job.domain_name || job.domain_id} · ${
        job.product_line_name || job.product_line_id
      }`
    );
    setSelectedJobId(job.job_id);
    setView("hitl");
  };

  const handleCancelSubmittedFromHistory = async (job) => {
    if (!job?.job_id || !job.cancel_available) return;
    try {
      const res = await cancelIngestionJob(job.job_id);
      showAlert(res?.message || "Cancellation accepted", "success");
      await refreshJobs();
    } catch (e) {
      showAlert(e?.data?.message || e.message || "Cancel failed", "error");
    }
  };

  const handleResumeFromHistory = async (job) => {
    if (!job?.job_id) return;
    try {
      const res = await resumeIngestionJob(job.job_id, "User resumed from UI");
      showAlert(res?.message || "Resume accepted", "success");
      await refreshJobs();
    } catch (e) {
      showAlert(e?.data?.message || e.message || "Resume failed", "error");
    }
  };

  const handleCancelSubmitted = async () => {
    if (!submittedJobId || cancelling) return;
    setCancelling(true);
    try {
      const res = await cancelIngestionJob(submittedJobId);
      showAlert(res.message || "Cancellation accepted", "success");
      setPreviewRefresh((n) => n + 1);
    } catch (e) {
      showAlert(e?.data?.message || e.message || "Cancel failed", "error");
    } finally {
      setCancelling(false);
    }
  };

  const jobCrumbLabel = selectedJobId
    ? selectedJobId.length > 28
      ? `${selectedJobId.slice(0, 26)}…`
      : selectedJobId
    : "Job";

  const showBreadcrumbs = view !== "history";

  return (
    <>
      {showBreadcrumbs ? (
        <nav className="ff-ingest-breadcrumbs" aria-label="Ingestion Studio">
          <Breadcrumbs
            separator={<NavigateNextIcon fontSize="small" />}
            className="ff-ingest-breadcrumbs-mui"
          >
            <Link
              component="button"
              type="button"
              underline="hover"
              className="ff-ingest-crumb"
              onClick={goHistory}
            >
              Ingest History
            </Link>

            {view === "submit" ? (
              <Typography
                component="span"
                className="ff-ingest-crumb ff-ingest-crumb-current"
              >
                New ingestion
              </Typography>
            ) : null}

            {view === "job" || view === "hitl" ? (
              view === "hitl" ? (
                <Link
                  component="button"
                  type="button"
                  underline="hover"
                  className="ff-ingest-crumb"
                  onClick={() => setView("job")}
                >
                  {jobCrumbLabel}
                </Link>
              ) : (
                <Typography
                  component="span"
                  className="ff-ingest-crumb ff-ingest-crumb-current"
                >
                  {jobCrumbLabel}
                </Typography>
              )
            ) : null}

            {view === "hitl" ? (
              <Typography
                component="span"
                className="ff-ingest-crumb ff-ingest-crumb-current"
              >
                HITL review
              </Typography>
            ) : null}
          </Breadcrumbs>
        </nav>
      ) : null}

      {view === "history" ? (
        <div className="ff-ingest-studio">
          <div className="ff-ingest-topbar">
            <button
              type="button"
              className="ff-btn ff-btn-primary ff-ingest-history-btn"
              onClick={goNewIngestion}
            >
              <AddIcon fontSize="small" />
              New Ingestion
            </button>
          </div>
          <IngestJobListPanel
            jobs={jobs}
            loading={loadingJobs}
            onOpenJob={openJob}
            onOpenHitl={openHitl}
            onCancelJob={handleCancelSubmittedFromHistory}
            onResumeJob={handleResumeFromHistory}
          />
        </div>
      ) : null}

      {view === "submit" ? (
        <div
          className={`ff-ingest-submit-layout${
            submittedJobId ? " is-split" : ""
          }`}
        >
          <IngestSubmitPanel
            customerId={customerId}
            customerName={customerName}
            submitted={!!submittedJobId}
            onSubmitted={(result) => {
              if (result?.job_id) setSubmittedJobId(result.job_id);
            }}
          />
          {submittedJobId ? (
            <IngestJobDetailsPanel
              jobId={submittedJobId}
              preview
              refreshKey={previewRefresh}
              onOpenHitl={openHitl}
              cancelling={cancelling}
              onViewProgress={() => openJob(submittedJobId)}
              onCancelIngestion={handleCancelSubmitted}
            />
          ) : null}
        </div>
      ) : null}

      {view === "job" ? (
        <IngestJobDetailsPanel
          jobId={selectedJobId}
          seedJob={selectedJob}
          showSummary={showJobSummary}
          onOpenHitl={openHitl}
        />
      ) : null}

      {view === "hitl" && hitlScope ? (
        <HitlReviewPanel scope={hitlScope} jobLabel={hitlLabel} />
      ) : null}
    </>
  );
}
