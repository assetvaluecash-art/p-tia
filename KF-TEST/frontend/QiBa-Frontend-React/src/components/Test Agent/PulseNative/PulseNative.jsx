import React from "react";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import "./PulseNative.css";
import PulseNativeProjectCard from "./PulseNativeProjectCard";
import PulseNativeWorkspace from "./PulseNativeWorkspace/PulseNativeWorkspace";
import { MAX_CARDS_PER_ROW } from "./constants";

export default function PulseNative({
  backToHome,
  projects = [],
  searchQuery = "",
  onSearchChange,
  currentPage = 1,
  totalPages = 1,
  onPageChange,
  selectedProjectId = null,
  onProjectSelect,
  loading = false,
  error = null,
}) {
  const gridStyle = {
    "--pulsenative-cards-per-row": String(MAX_CARDS_PER_ROW),
  };

  return (
    <div className="pulsenative-root">
      <div className="pulsenative-container">
        <header className="pulsenative-header">
          <nav className="pulsenative-breadcrumb" aria-label="Breadcrumb">
            <button
              type="button"
              className="pulsenative-breadcrumb-link"
              onClick={() => backToHome?.()}
            >
              Pulse
            </button>
            <ChevronRight size={14} strokeWidth={2} aria-hidden="true" />
            <span className="current">Projects</span>
          </nav>
          <p className="pulsenative-eyebrow">PULSE AUTOMATION WORKSPACE</p>
          <h1 className="pulsenative-title">Select a Project</h1>
          <p className="pulsenative-description">
            Choose a project to create, manage, and run automation.
          </p>
        </header>

        <div className="pulsenative-search">
          <Search
            className="pulsenative-search-icon"
            size={16}
            strokeWidth={2}
            aria-hidden="true"
          />
          <input
            type="search"
            className="pulsenative-search-input"
            placeholder="Search Projects or Repositories"
            value={searchQuery}
            onChange={(e) => onSearchChange?.(e.target.value)}
            aria-label="Search Projects or Repositories"
          />
        </div>

        {loading ? (
          <p className="pulsenative-projects-status">Loading projects…</p>
        ) : error ? (
          <p className="pulsenative-projects-status pulsenative-projects-status--error">
            {error}
          </p>
        ) : projects.length === 0 ? (
          <p className="pulsenative-projects-status">No projects found.</p>
        ) : (
          <div className="pulsenative-project-grid" style={gridStyle}>
            {projects.map((project) => (
              <PulseNativeProjectCard
                key={project.id}
                project={project}
                selected={selectedProjectId === project.id}
                onSelect={onProjectSelect}
              />
            ))}
          </div>
        )}

        {totalPages > 1 ? (
          <nav className="pulsenative-pagination" aria-label="Project pages">
            <button
              type="button"
              className="pulsenative-pagination-btn"
              onClick={() => onPageChange?.(currentPage - 1)}
              disabled={currentPage <= 1}
              aria-label="Previous page"
            >
              <ChevronLeft size={16} strokeWidth={2} />
              
            </button>
            <span className="pulsenative-pagination-indicator">
              Page {currentPage} of {totalPages}
            </span>
            <button
              type="button"
              className="pulsenative-pagination-btn"
              onClick={() => onPageChange?.(currentPage + 1)}
              disabled={currentPage >= totalPages}
              aria-label="Next page"
            >
              
              <ChevronRight size={16} strokeWidth={2} />
            </button>
          </nav>
        ) : null}
      </div>
    </div>
  );
}

export function PulseNativeWrapper({ backToHome = {} }) {
  return (
    <PulseNativeWorkspace backToHome={backToHome} HomeComponent={PulseNative} />
  );
}
