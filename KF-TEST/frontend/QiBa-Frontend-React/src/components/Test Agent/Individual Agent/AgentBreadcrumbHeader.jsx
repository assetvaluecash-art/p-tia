import React from "react";
import { IconButton, Tooltip } from "@mui/material";
import { Info, Sparkles } from "lucide-react";

import "../CLI/CliAgent.css";
import "./agentBreadcrumbHeader.css";

export default function AgentBreadcrumbHeader({
  items = [],
  showWorkflowInfo = false,
  onWorkflowClick,
  rightContent,
  eyebrow = "Agent workspace",
  description,
  icon: HeaderIcon = Sparkles,
}) {
  const current = items[items.length - 1];
  const parents = items.slice(0, -1);

  return (
    <div className="cliagent-header d-flex flex-wrap align-items-start justify-content-between gap-4">
      <div className="cliagent-min-w-0">
        <div className="cliagent-breadcrumb">
          {parents.map((item) => (
            <React.Fragment key={item.label}>
              <span
                className="cliagent-breadcrumb-link"
                onClick={item.onClick}
              >
                {item.label}
              </span>
              <span>&rsaquo;</span>
            </React.Fragment>
          ))}
          <span className="current">{current?.label}</span>
        </div>

        <div className="d-flex align-items-center gap-3">
          <span className="cliagent-header-icon">
            <HeaderIcon size={18} aria-hidden="true" />
          </span>
          <div>
            <div className="cliagent-eyebrow">{eyebrow}</div>
            <h1 className="cliagent-title m-0">{current?.label}</h1>
          </div>
          {showWorkflowInfo ? (
            <Tooltip title="Workflow Overview">
              <IconButton
                size="small"
                className="individual-agent-info-btn"
                onClick={onWorkflowClick}
                aria-label="Workflow overview"
              >
                <Info size={18} />
              </IconButton>
            </Tooltip>
          ) : null}
        </div>

        {description ? (
          <p className="cliagent-description m-0 mt-3">{description}</p>
        ) : null}
      </div>

      {rightContent ? (
        <div className="agent-header-right d-flex align-items-center gap-2 flex-shrink-0">
          {rightContent}
        </div>
      ) : null}
    </div>
  );
}
