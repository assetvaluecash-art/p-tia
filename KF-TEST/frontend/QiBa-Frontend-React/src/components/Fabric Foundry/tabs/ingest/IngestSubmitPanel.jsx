import React, { useEffect, useMemo, useState } from "react";
import Switch from "@mui/material/Switch";
import { showAlert } from "../../../../common/AlertMessage";
import {
  DOCUMENT_NATURES,
  REVIEW_POLICIES,
} from "../../ingestStudioConstants";
import {
  getIngestionContext,
  listIngestionCustomers,
  listReviewPolicies,
  submitIngestionJob,
} from "../../fabricFoundryService";

const TARGET_SOURCES = [
  { value: "ado", label: "ADO" },
  { value: "sharepoint", label: "SharePoint" },
  { value: "jira", label: "Jira" },
];

const SOURCE_ACCEPT = ".docx,.pdf,.xlsx,.txt,.csv";
const SOURCE_EXTENSIONS = [".docx", ".pdf", ".xlsx", ".txt", ".csv"];
const MAX_SOURCE_FILES = 50;
const MAX_SOURCE_BYTES = 100 * 1024 * 1024;

function fileExtension(name) {
  const dot = name.lastIndexOf(".");
  return dot >= 0 ? name.slice(dot).toLowerCase() : "";
}

export default function IngestSubmitPanel({
  customerId,
  customerName,
  submitted = false,
  onSubmitted,
}) {
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [customers, setCustomers] = useState([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState(customerId || "");
  const [context, setContext] = useState(null);
  const [policies, setPolicies] = useState(REVIEW_POLICIES);
  const [domainId, setDomainId] = useState("");
  const [productLineId, setProductLineId] = useState("");
  const [sourceFiles, setSourceFiles] = useState([]);
  const [targetSource, setTargetSource] = useState("");
  const [documentNature, setDocumentNature] = useState("qe_assets");
  const [hitlMode, setHitlMode] = useState("review_ambiguous");
  const [forceRewrite, setForceRewrite] = useState(false);

  useEffect(() => {
    setSelectedCustomerId(customerId || "");
  }, [customerId]);

  useEffect(() => {
    let cancelled = false;
    async function loadPolicies() {
      try {
        const res = await listReviewPolicies();
        if (cancelled) return;
        const list = res?.policies || [];
        if (!list.length) return;
        setPolicies(list);
        setHitlMode((current) =>
          list.some((policy) => policy.value === current)
            ? current
            : list[0].value
        );
      } catch (e) {
        if (!cancelled) {
          showAlert(e.message || "Failed to load review policies", "error");
        }
      }
    }
    loadPolicies();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function loadCustomers() {
      try {
        const res = await listIngestionCustomers();
        if (cancelled) return;
        const list = res?.customers || [];
        setCustomers(list);
        setSelectedCustomerId((current) => {
          if (current && list.some((c) => c.customer_id === current)) return current;
          if (customerId && list.some((c) => c.customer_id === customerId)) {
            return customerId;
          }
          return current || "";
        });
      } catch (e) {
        if (!cancelled) {
          showAlert(e.message || "Failed to load customers", "error");
          setCustomers([]);
        }
      }
    }
    loadCustomers();
    return () => {
      cancelled = true;
    };
  }, [customerId]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!selectedCustomerId) {
        setContext(null);
        setDomainId("");
        setProductLineId("");
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const ctx = await getIngestionContext(selectedCustomerId);
        if (cancelled) return;
        setContext(ctx);
        const firstDomain = ctx?.domains?.[0];
        setDomainId(firstDomain?.id || "");
        setProductLineId(firstDomain?.product_lines?.[0]?.id || "");
      } catch (e) {
        if (!cancelled) {
          showAlert(e.message || "Failed to load ingestion context", "error");
          setContext(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [selectedCustomerId]);

  const selectedDomain = useMemo(
    () => (context?.domains || []).find((d) => d.id === domainId) || null,
    [context, domainId]
  );

  const productLines = selectedDomain?.product_lines || [];

  useEffect(() => {
    if (!productLines.some((p) => p.id === productLineId)) {
      setProductLineId(productLines[0]?.id || "");
    }
  }, [productLines, productLineId]);

  const hasFiles = sourceFiles.length > 0;
  const hasTarget = !!targetSource;
  const canSubmit =
    !!selectedCustomerId &&
    !!domainId &&
    !!productLineId &&
    hasFiles !== hasTarget &&
    !!documentNature &&
    !submitting &&
    !submitted;

  const handleSourceFiles = (event) => {
    const picked = Array.from(event.target.files || []);
    event.target.value = "";
    if (!picked.length) return;

    const invalidType = picked.filter(
      (file) => !SOURCE_EXTENSIONS.includes(fileExtension(file.name))
    );
    const oversized = picked.filter((file) => file.size > MAX_SOURCE_BYTES);
    if (invalidType.length || oversized.length) {
      showAlert(
        "Choose DOCX, PDF, XLSX, TXT, or CSV files up to 100MB each.",
        "error"
      );
      return;
    }
    if (picked.length > MAX_SOURCE_FILES) {
      showAlert(`Choose at most ${MAX_SOURCE_FILES} files.`, "error");
      return;
    }
    setTargetSource("");
    setSourceFiles(picked);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    try {
      const result = await submitIngestionJob({
        customer_id: selectedCustomerId,
        domain: domainId,
        product_line_id: productLineId,
        document_nature: documentNature,
        hitl_mode: hitlMode,
        force_rewrite: forceRewrite,
        context_tags: "",
        project_ids: "",
        files: sourceFiles,
      });
      const queueNote =
        result.queue_position != null
          ? ` Queue position ${result.queue_position}.`
          : "";
      showAlert(
        `${result.message || "Ingestion submitted"}${queueNote}`,
        "success"
      );
      onSubmitted?.(result);
    } catch (err) {
      showAlert(
        err?.data?.message || err.message || "Submit failed",
        "error"
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (loading && !context && !customers.length) {
    return <div className="ff-loading">Loading ingestion context…</div>;
  }

  const hasConfiguredScope = (context?.domains || []).length > 0;
  const locked = submitted || submitting;

  return (
    <div className={`ff-card ff-ingest-submit-card${submitted ? " is-submitted" : ""}`}>
      <div className={submitted ? "ff-ingest-fade" : undefined}>
        <div className="ff-card-head-row">
          <div>
            <span className="ff-cap-panel-kicker">Ingestion Studio</span>
            <h2>Configure an ingestion run</h2>
            <p className="ff-card-intro" style={{ marginBottom: 0 }}>
              Domain and product line come from customer configuration — document
              content never chooses them.
            </p>
          </div>
          <span className="ff-chip ff-chip-blue">
            {context?.customer_name ||
              customers.find((c) => c.customer_id === selectedCustomerId)
                ?.customer_name ||
              customerName ||
              selectedCustomerId ||
              "No customer"}
          </span>
        </div>

        <form className="ff-ingest-form" onSubmit={handleSubmit} id="ff-ingest-form">
            <fieldset className="ff-ingest-scope" disabled={locked}>
              <div className="ff-ingest-scope-grid">
                <div className="ff-ingest-scope-col">
                  <h3 className="ff-ingest-section-title">Scope</h3>
                  <label className="ff-field">
                    <span>
                      Customer <em className="ff-req">*</em>
                    </span>
                    <select
                      className="ff-input"
                      value={selectedCustomerId}
                      onChange={(e) => setSelectedCustomerId(e.target.value)}
                    >
                      <option value="">Select customer</option>
                      {customers.map((customer) => (
                        <option
                          key={customer.customer_id}
                          value={customer.customer_id}
                        >
                          {customer.customer_name || customer.customer_id}
                        </option>
                      ))}
                    </select>
                  </label>
                  {selectedCustomerId && !hasConfiguredScope ? (
                    <div className="ff-alert ff-alert-warn">
                      No configured domains with applicable product lines yet.
                      Finish Customer Contextualization, then return here.
                    </div>
                  ) : null}
                  <label className="ff-field">
                    <span>Domain</span>
                    <select
                      className="ff-input"
                      value={domainId}
                      onChange={(e) => setDomainId(e.target.value)}
                    >
                      {(context?.domains || []).map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="ff-field">
                    <span>Product line</span>
                    <select
                      className="ff-input"
                      value={productLineId}
                      onChange={(e) => setProductLineId(e.target.value)}
                    >
                      {productLines.map((pl) => (
                        <option key={pl.id} value={pl.id}>
                          {pl.name}
                          {pl.aliases?.length ? ` (${pl.aliases[0]})` : ""}
                        </option>
                      ))}
                    </select>
                  </label>
                  <p className="ff-muted-note" style={{ margin: "4px 0 8px" }}>
                    Choose a source document or a target source.
                  </p>
                  <div className="ff-field">
                    <span>Source document</span>
                    <div className="ff-file-picker">
                      <label className="ff-file-picker-btn">
                        Choose files
                        <input
                          type="file"
                          multiple
                          accept={SOURCE_ACCEPT}
                          onChange={handleSourceFiles}
                        />
                      </label>
                      <span className="ff-file-picker-hint">
                        (Choose DOCX, PDF, XLSX, TXT, CSV files (Max 50 files,
                        100MB each))
                      </span>
                    </div>
                    {sourceFiles.length ? (
                      <ul className="ff-file-picker-list">
                        {sourceFiles.map((file) => (
                          <li key={`${file.name}-${file.size}`}>{file.name}</li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                  <label className="ff-field">
                    <span>Target source</span>
                    <select
                      className="ff-input"
                      value={targetSource}
                      onChange={(e) => {
                        const next = e.target.value;
                        setTargetSource(next);
                        if (next) setSourceFiles([]);
                      }}
                    >
                      <option value="">Select target source</option>
                      {TARGET_SOURCES.map((source) => (
                        <option key={source.value} value={source.value}>
                          {source.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="ff-field ff-ingest-toggle">
                    <span>Force rewrite (env + permission required)</span>
                    <Switch
                      size="small"
                      checked={forceRewrite}
                      onChange={(e) => setForceRewrite(e.target.checked)}
                      inputProps={{
                        "aria-label": "Force rewrite (env + permission required)",
                      }}
                    />
                  </label>
                </div>

                <div className="ff-ingest-scope-col">
                  <h3 className="ff-ingest-section-title">Documents</h3>
                  <fieldset className="ff-field">
                    <legend>Document nature</legend>
                    <div className="ff-choice-stack">
                      {DOCUMENT_NATURES.map((n) => (
                        <label
                          key={n.value}
                          className={`ff-choice-card ff-choice-card-compact ${
                            documentNature === n.value ? "is-active" : ""
                          }`}
                        >
                          <input
                            type="radio"
                            name="document_nature"
                            value={n.value}
                            checked={documentNature === n.value}
                            onChange={() => setDocumentNature(n.value)}
                          />
                          <strong>{n.label}</strong>
                          <span>{n.description}</span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <h3 className="ff-ingest-section-title">Review policy</h3>
                  <div className="ff-choice-stack">
                    {policies.map((p) => (
                      <label
                        key={p.value}
                        className={`ff-choice-card ff-choice-card-compact ${
                          hitlMode === p.value ? "is-active" : ""
                        }`}
                      >
                        <input
                          type="radio"
                          name="hitl_mode"
                          value={p.value}
                          checked={hitlMode === p.value}
                          onChange={() => setHitlMode(p.value)}
                        />
                        <strong>{p.label}</strong>
                        <span>{p.description}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            </fieldset>
          </form>
      </div>

      {hasConfiguredScope && !submitted ? (
        <div className="ff-btn-row ff-ingest-submit-actions">
          <button
            type="submit"
            form="ff-ingest-form"
            className="ff-btn ff-btn-primary"
            disabled={!canSubmit}
          >
            {submitting ? "Submitting…" : "Submit ingestion"}
          </button>
        </div>
      ) : null}
    </div>
  );
}
