import React, { useEffect, useState } from "react";
import { ScanSearch, SquarePen } from "lucide-react";
import CliIngestPanel from "./CliIngestPanel";
import {
  BASE_URL,
  getCliFetchOptions,
  getCliRunsMetrics,
  getCliRunsTable,
} from "../cliService";
import { showAlert } from "../../../../common/AlertMessage";
import FilePreviewModal from "../../../../common/FilePreviewModal";

export default function CliWorkspace({ backToHome = {}, HomeComponent }) {
  const [view, setView] = useState("home");
  const [viewRunId, setViewRunId] = useState("");
  const [viewRunLive, setViewRunLive] = useState(false);
  const [viewRunStatus, setViewRunStatus] = useState("");
  const [viewInputSource, setViewInputSource] = useState("");
  const [viewQueryUrl, setViewQueryUrl] = useState("");
  const [metrics, setMetrics] = useState(null);
  const [metricsError, setMetricsError] = useState(false);
  const [table, setTable] = useState(null);
  const [tableError, setTableError] = useState(false);
  const [preview, setPreview] = useState({
    open: false,
    url: "",
    fileName: "",
    fetchOptions: undefined,
  });

  useEffect(() => {
    if (view !== "home") return undefined;

    let cancelled = false;

    (async () => {
      try {
        const data = await getCliRunsMetrics();
        if (!cancelled) {
          setMetricsError(false);
          setMetrics(Array.isArray(data) ? data : []);
        }
      } catch (error) {
        showAlert(error?.message || "Failed to load metrics");
        if (!cancelled) {
          setMetrics([]);
          setMetricsError(true);
        }
      }
    })();

    (async () => {
      try {
        const data = await getCliRunsTable();
        if (!cancelled) {
          setTableError(false);
          setTable(data || null);
        }
      } catch (error) {
        showAlert(error?.message || "Failed to load runs table");
        if (!cancelled) {
          setTable(null);
          setTableError(true);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [view]);

  const handlePreview = (row, url) => {
    if (!url) return;
    const nameFromPath =
      String(url).split("/").filter(Boolean).pop()?.split("?")[0] || "preview";
    setPreview({
      open: true,
      url,
      fileName: row?.file_name || row?.fileName || row?.name || nameFromPath,
      fetchOptions: getCliFetchOptions(),
    });
  };

  const openIngest = () => {
    setViewRunId("");
    setViewRunLive(false);
    setViewRunStatus("");
    setViewInputSource("");
    setViewQueryUrl("");
    setView("ingest");
  };

  const openRunDetails = (runId, row) => {
    if (!runId) return;
    const status =
      row?.status ??
      row?.overall_status ??
      row?.overallStatus ??
      row?.run_status ??
      row?.runStatus ??
      "";
    const normalized = String(status)
      .trim()
      .toLowerCase()
      .replace(/[\s-]+/g, "_");
    const isTerminal = [
      "completed",
      "complete",
      "succeeded",
      "success",
      "passed",
      "failed",
      "error",
      "rejected",
      "cancelled",
      "canceled",
      "partial",
    ].includes(normalized);
    const isLive =
      !isTerminal &&
      [
        "pending",
        "running",
        "in_progress",
        "processing",
        "queued",
        "accepted",
        "started",
        "ingesting",
        "awaiting_review",
      ].includes(normalized);

    setViewRunId(String(runId));
    setViewRunLive(isLive);
    setViewRunStatus(String(status || ""));
    setViewInputSource(row?.input_source || row?.inputSource || "");
    setViewQueryUrl(row?.ado_query_url || row?.adoQueryUrl || row?.query_url || "");
    setView("ingest");
  };

  const handleBackToHome = () => {
    setViewRunId("");
    setViewRunLive(false);
    setViewRunStatus("");
    setViewInputSource("");
    setViewQueryUrl("");
    setView("home");
  };

  if (view === "ingest") {
    return (
      <CliIngestPanel
        onBack={handleBackToHome}
        viewRunId={viewRunId || undefined}
        viewRunStatus={viewRunStatus}
        viewInputSource={viewInputSource}
        viewQueryUrl={viewQueryUrl}
        liveStream={viewRunLive}
      />
    );
  }

  const Shell = HomeComponent;

  return (
    <>
      <Shell
        backToHome={backToHome}
        title="Closed Loop Release Intelligence"
        description="Analyze release-level quality documents to identify coverage gaps, recurring patterns, and opportunities to strengthen future releases."
        buttonLabel="New Release analysis"
        icon={ScanSearch}
        buttonIcon={SquarePen}
        onButtonClick={openIngest}
        metrics={metrics}
        metricsError={metricsError}
        tableTitle="Release Intelligence Runs"
        tableSubtitle="Track recent release-level quality analyses, their status, scope, and generated insights."
        table={table}
        tableError={tableError}
        onPreview={handlePreview}
        onRunIdClick={openRunDetails}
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
    </>
  );
}
