import React, { useEffect, useState } from "react";
import { showAlert } from "../../../common/AlertMessage";
import {
  asList,
  listIndustries,
  listOntologiesForIndustry,
  onboardCustomer,
  pickId,
  pickLabel,
} from "../fabricFoundryService";

export default function CustomerOverviewTab({ onSuccess, onWorkspaceCreated }) {
  const [industries, setIndustries] = useState([]);
  const [industryId, setIndustryId] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [ontologyPack, setOntologyPack] = useState(null);
  const [loadingIndustries, setLoadingIndustries] = useState(true);
  const [loadingOntologies, setLoadingOntologies] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [successNotice, setSuccessNotice] = useState(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoadingIndustries(true);
      setError("");
      try {
        const industryData = await listIndustries();
        if (cancelled) return;
        setIndustries(asList(industryData, ["industries"]));
      } catch (e) {
        if (!cancelled) setError(e.message || "Failed to load industries");
      } finally {
        if (!cancelled) setLoadingIndustries(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!industryId) {
      setOntologyPack(null);
      return;
    }
    let cancelled = false;
    (async () => {
      setLoadingOntologies(true);
      setError("");
      try {
        const data = await listOntologiesForIndustry(industryId);
        if (!cancelled) setOntologyPack(data);
      } catch (e) {
        if (!cancelled) {
          setError(e.message || "Failed to load ontologies");
          setOntologyPack(null);
        }
      } finally {
        if (!cancelled) setLoadingOntologies(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [industryId]);

  const ontologyList = asList(ontologyPack, ["ontologies", "ontology"]);
  const ontologies = ontologyList.length
    ? ontologyList
    : ontologyPack?.ontology && typeof ontologyPack.ontology === "object"
      ? [ontologyPack.ontology]
      : ontologyPack?.ontology_id || ontologyPack?.ontology_name
        ? [ontologyPack]
        : [];
  const selectedIndustry = industries.find((item) => pickId(item) === industryId);
  const name = customerName.trim();
  const canContinue = Boolean(industryId && name && !submitting);

  const handleContinue = async () => {
    if (!industryId) {
      showAlert("Select an industry to continue.", "error");
      return;
    }
    if (!name) {
      showAlert("Enter a customer name to continue.", "error");
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      const res = await onboardCustomer({
        customer_name: name,
        industry_id: industryId,
      });
      if (!res?.customer_id) {
        showAlert("Workspace created but no customer_id in response.", "error");
        return;
      }
      const customer = {
        tenant_id: res.tenant_id || "",
        customer_id: String(res.customer_id),
        customer_name: res.customer_name || name,
        industry_id: res.industry_id || industryId,
        industry_name:
          res.industry_name ||
          ontologyPack?.industry_name ||
          pickLabel(selectedIndustry, industryId),
        status: res.status || "ACTIVE",
      };
      const message = `Welcome to Pulse AI Fabric Foundry, ${customer.customer_name}. Your ${customer.industry_name} workspace has been created successfully. Next, let us configure your knowledge context.`;
      onWorkspaceCreated?.(customer);
      setSuccessNotice({ message, customer });
    } catch (err) {
      setError(err.message || "Failed to set up workspace");
      showAlert(err.message || "Failed to set up workspace", "error");
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingIndustries) {
    return <div className="ff-loading">Loading industries…</div>;
  }

  return (
    <div className="ff-overview">
      {error ? <div className="ff-alert ff-alert-error">{error}</div> : null}

      <div className="ff-overview-workspace">
        <section className="ff-card ff-overview-section">
          <h2>Customer context</h2>
          <p className="ff-card-intro">
            Choose the industry foundation and name the customer workspace you’re configuring.
          </p>

          <div className="ff-overview-select-stack">
            <div className="ff-field">
              <label htmlFor="ff-industry">
                Industry <span className="req">*</span>
              </label>
              <select
                id="ff-industry"
                className="ff-select"
                value={industryId}
                onChange={(e) => setIndustryId(e.target.value)}
              >
                <option value="">Select industry</option>
                {industries.map((item) => {
                  const id = pickId(item);
                  return (
                    <option key={id} value={id}>
                      {pickLabel(item)}
                    </option>
                  );
                })}
              </select>
            </div>
            <div className="ff-field" style={{ marginBottom: 0 }}>
              <label htmlFor="ff-customer-name">
                Customer name <span className="req">*</span>
              </label>
              <input
                id="ff-customer-name"
                className="ff-input"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Enter customer name"
                autoComplete="organization"
              />
            </div>
          </div>
        </section>

        <section className="ff-card ff-overview-section">
          <h2>Business Ontology</h2>
          <p className="ff-card-intro">
            Read-only preview for the selected industry. Domains are configured
            next.
          </p>
          {!industryId ? (
            <div className="ff-alert ff-alert-info" style={{ marginBottom: 0 }}>
              Choose an industry to see the business ontology.
            </div>
          ) : loadingOntologies ? (
            <div className="ff-loading">Loading business ontology…</div>
          ) : ontologies.length === 0 ? (
            <div className="ff-alert ff-alert-info" style={{ marginBottom: 0 }}>
              No active ontologies for this industry.
            </div>
          ) : (
            <div className="ff-ontology-meta-grid">
              {ontologies.map((ontology) => (
                <div key={pickId(ontology)} className="ff-ontology-meta-card">
                  <div className="ff-ontology-meta-label">Ontology</div>
                  <div className="ff-ontology-meta-value">
                    {ontology.ontology_name || pickLabel(ontology)}
                  </div>
                  <div className="ff-ontology-meta-row">
                    <span>
                      Version <strong>{ontology.version || "—"}</strong>
                    </span>
                    <span className="ff-chip ff-chip-green">
                      {ontology.status || "ACTIVE"}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <div className="ff-btn-row">
        <button
          type="button"
          className="ff-btn ff-btn-primary"
          onClick={handleContinue}
          disabled={!canContinue}
        >
          {submitting ? "Setting up…" : "Set up workspace & continue"}
        </button>
      </div>

      {successNotice ? (
        <div className="ff-modal-backdrop" role="presentation">
          <div
            className="ff-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ff-workspace-ready-title"
          >
            <button
              type="button"
              className="ff-modal-close"
              aria-label="Close"
              onClick={() => setSuccessNotice(null)}
            >
              ×
            </button>
            <h2 id="ff-workspace-ready-title">Workspace ready</h2>
            <p>{successNotice.message}</p>
            <div className="ff-btn-row">
              <button
                type="button"
                className="ff-btn ff-btn-primary"
                onClick={() => {
                  const customer = successNotice.customer;
                  setSuccessNotice(null);
                  onSuccess?.(customer);
                }}
              >
                Proceed to contextualization
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
