import React from "react";
import { ScanSearch, SquarePen } from "lucide-react";

export default function CliAgentHeader({
  breadcrumbRoot = "Pulse",
  eyebrow = "Agent workspace",
  title,
  description,
  buttonLabel,
  onButtonClick,
  icon: HeaderIcon = ScanSearch,
  buttonIcon: ButtonIcon = SquarePen,
  backToHome = {},
  extraActions,
}) {
  return (
    <div className="cliagent-header d-flex flex-wrap align-items-start justify-content-between gap-4">
      <div className="cliagent-min-w-0">
        <div className="cliagent-breadcrumb">
          <span
            className="cliagent-breadcrumb-link"
            onClick={() => {
              backToHome?.();
            }}
          >
            {breadcrumbRoot}
          </span>
          <span>&rsaquo;</span>
          <span className="current">{title}</span>
        </div>

        <div className="d-flex align-items-center gap-3">
          <span className="cliagent-header-icon">
            <HeaderIcon size={18} aria-hidden="true" />
          </span>
          <div>
            <div className="cliagent-eyebrow">{eyebrow}</div>
            <h1 className="cliagent-title m-0">{title}</h1>
          </div>
        </div>

        {description ? (
          <p className="cliagent-description m-0 mt-3">{description}</p>
        ) : null}
      </div>

      {(extraActions || buttonLabel) ? (
        <div className="d-flex align-items-center gap-2 flex-shrink-0">
          {extraActions}
          {buttonLabel ? (
            <button
              type="button"
              className="btn cliagent-btn-primary"
              onClick={onButtonClick}
            >
              <ButtonIcon size={16} aria-hidden="true" />
              {buttonLabel}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}