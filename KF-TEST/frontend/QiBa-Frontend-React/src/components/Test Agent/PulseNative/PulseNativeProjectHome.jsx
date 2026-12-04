import React, { useEffect, useMemo, useState } from "react";
import { ArrowRight, ChevronRight, GitBranch, PenLine, Play } from "lucide-react";
import "./PulseNative.css";
import { getPulseNativeRuns } from "./pulseNativeService";
import { showAlert } from "../../../common/AlertMessage";
import PulseNativeDataTable from "./PulseNativeDataTable";

const EMPTY_TABLE = {
  columnDetails: [],
  columnOrder: [],
  data: [],
  total: 0,
};

const FINISHED_STATUSES = new Set([
  "completed",
  "success",
  "failed",
  "cancelled",
  "canceled",
]);

function normalizeStatus(value) {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, "");
}

function isFinishedRun(row) {
  return FINISHED_STATUSES.has(normalizeStatus(row?.status ?? row?.state));
}

function createdTime(row) {
  const value = row?.created_at ?? row?.createdAt ?? row?.started_at ?? row?.started ?? "";
  const time = Date.parse(value);
  return Number.isNaN(time) ? 0 : time;
}

function OptionCard({ eyebrow, title, description, action, icon }) {
  return (
    <button type="button" className="pulsenative-project-card pulsenative-option-card">
      {icon}
      <div className="pulsenative-project-card-body">
        <p className="pulsenative-eyebrow">{eyebrow}</p>
        <h2 className="pulsenative-project-card-name">{title}</h2>
        <p className="pulsenative-project-card-desc">{description}</p>
      </div>
      <div className="pulsenative-project-card-footer">
        <span className="pulsenative-project-card-open">
          {action}
          <span className="pulsenative-project-card-open-icon" aria-hidden="true">
            <ArrowRight size={16} strokeWidth={2} />
          </span>
        </span>
      </div>
    </button>
  );
}

export default function PulseNativeProjectHome({ project, onBackToProjects }) {
  const { name, repository, branch } = project || {};
  const [table, setTable] = useState(EMPTY_TABLE);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    (async () => {
      try {
        const data = await getPulseNativeRuns(project?.id);
        if (!cancelled) {
          setTable(data?.data ? data : { ...EMPTY_TABLE, ...data });
          setError(null);
        }
      } catch (err) {
        showAlert(err?.message || "Failed to load workflows");
        if (!cancelled) {
          setTable(EMPTY_TABLE);
          setError(err?.message || "Failed to load workflows");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [project?.id]);

  const { activeTable, recentTable } = useMemo(() => {
    const rows = Array.isArray(table?.data) ? table.data : [];
    const active = [];
    const recent = [];

    rows.forEach((row) => {
      if (isFinishedRun(row)) recent.push(row);
      else active.push(row);
    });

    active.sort((a, b) => createdTime(b) - createdTime(a));
    recent.sort((a, b) => createdTime(b) - createdTime(a));

    return {
      activeTable: {
        ...table,
        data: active,
        total: active.length,
      },
      recentTable: {
        ...table,
        data: recent,
        total: recent.length,
      },
    };
  }, [table]);

  return (
    <div className="pulsenative-root">
      <div className="pulsenative-container">
        <header className="pulsenative-header">
          <nav className="pulsenative-breadcrumb" aria-label="Breadcrumb">
            <button
              type="button"
              className="pulsenative-breadcrumb-link"
              onClick={onBackToProjects}
            >
              Projects
            </button>
            <ChevronRight size={14} strokeWidth={2} aria-hidden="true" />
            <span className="current">{name}</span>
          </nav>
          <h1 className="pulsenative-title">{name}</h1>
          <p className="pulsenative-home-meta">
            <span>{repository || "—"}</span>
            <span className="pulsenative-project-card-branch">
              <GitBranch size={15} strokeWidth={2} aria-hidden="true" />
              <span className="pulsenative-project-card-branch-text">
                {branch || "—"}
              </span>
            </span>
          </p>
        </header>

        <div className="pulsenative-option-grid">
          <OptionCard
            eyebrow="01 · Design"
            title="Design Studio"
            description="Create and organize features, scenarios, test data, and locators."
            action="Open Design Studio"
            icon={
              <PenLine
                className="pulsenative-project-card-icon"
                size={28}
                strokeWidth={2}
                aria-hidden="true"
              />
            }
          />
          <OptionCard
            eyebrow="02 · Execute"
            title="Test Execution"
            description="Select test suites, choose an environment, and monitor execution results."
            action="Open Test Execution"
            icon={
              <Play
                className="pulsenative-project-card-icon"
                size={28}
                strokeWidth={2}
                aria-hidden="true"
              />
            }
          />
        </div>

        {loading ? (
          <p className="pulsenative-projects-status">Loading runs…</p>
        ) : error ? (
          <p className="pulsenative-projects-status pulsenative-projects-status--error">
            {error}
          </p>
        ) : (
          <>
            <PulseNativeDataTable
              title="Active Runs"
              subtitle="Monitor test runs currently in progress."
              tableData={activeTable}
              emptyMessage="No active runs. Start a run from Test Execution."
            />
            <PulseNativeDataTable
              title="Recent Runs"
              subtitle="Your Most Recently Completed Runs"
              tableData={recentTable}
              emptyMessage="Finished runs will appear here."
            />
          </>
        )}
      </div>
    </div>
  );
}
