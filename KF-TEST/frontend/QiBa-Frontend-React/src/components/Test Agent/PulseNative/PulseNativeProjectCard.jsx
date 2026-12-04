import React from "react";
import { ArrowRight, FolderGit2, GitBranch } from "lucide-react";

export default function PulseNativeProjectCard({
  project,
  selected = false,
  onSelect,
}) {
  const { name, description, adoProject, repository, branch } = project || {};

  return (
    <button
      type="button"
      className={`pulsenative-project-card${selected ? " is-selected" : ""}`}
      onClick={() => onSelect?.(project)}
    >
      <FolderGit2
        className="pulsenative-project-card-icon"
        size={28}
        strokeWidth={2}
        aria-hidden="true"
      />
      <div className="pulsenative-project-card-body">
        <h3 className="pulsenative-project-card-name">{name}</h3>
        {description ? (
          <p className="pulsenative-project-card-desc">{description}</p>
        ) : null}
        <dl className="pulsenative-project-card-meta">
          <div className="pulsenative-project-card-meta-row">
            <dt>Azure DevOps Project</dt>
            <dd>{adoProject || "—"}</dd>
          </div>
          <div className="pulsenative-project-card-meta-row">
            <dt>Repository</dt>
            <dd>{repository || "—"}</dd>
          </div>
        </dl>
      </div>
      <div className="pulsenative-project-card-footer">
        {branch ? (
          <span className="pulsenative-project-card-branch">
            <GitBranch size={15} strokeWidth={2} aria-hidden="true" />
            <span className="pulsenative-project-card-branch-text">{branch}</span>
          </span>
        ) : null}
        <span className="pulsenative-project-card-open">
          Open Project
          <span className="pulsenative-project-card-open-icon" aria-hidden="true">
            <ArrowRight size={16} strokeWidth={2} />
          </span>
        </span>
      </div>
    </button>
  );
}
