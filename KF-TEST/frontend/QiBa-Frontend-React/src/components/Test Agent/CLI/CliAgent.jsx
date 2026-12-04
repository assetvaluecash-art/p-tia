import React from "react";
import "./CliAgent.css";
import CliAgentHeader from "./CliAgentHeader";
import CliMatrix from "./CliMatrix";
import CliDataTable from "./CliDataTable";
import CliWorkspace from "./CliWorkspace/CliWorkspace";

export default function CliAgent({
  backToHome,
  breadcrumbRoot,
  eyebrow,
  title,
  description,
  buttonLabel,
  onButtonClick,
  icon,
  buttonIcon,
  metrics,
  metricsMaxPerRow,
  metricsError,
  table,
  tableTitle,
  tableSubtitle,
  tableBadge,
  tableError,
  onPreview,
  onRunIdClick,
  children,
}) {
  return (
    <div className="cliagent-root">
      <div className="cliagent-container">
        <CliAgentHeader
          breadcrumbRoot={breadcrumbRoot}
          eyebrow={eyebrow}
          title={title}
          description={description}
          buttonLabel={buttonLabel}
          onButtonClick={onButtonClick}
          icon={icon}
          buttonIcon={buttonIcon}
          backToHome={backToHome}
        />
        {metrics?.length || metricsError ? (
          <CliMatrix
            metrics={metrics}
            maxPerRow={metricsMaxPerRow}
            error={metricsError ? "Failed to load Insights" : undefined}
          />
        ) : null}
        {table || tableError ? (
          <CliDataTable
            title={tableTitle}
            subtitle={tableSubtitle}
            badge={tableBadge}
            tableData={table}
            error={tableError ? "Failed to load Table" : undefined}
            onPreview={onPreview}
            onRunIdClick={onRunIdClick}
          />
        ) : null}
        {children}
      </div>
    </div>
  );
}

export function Demo({ backToHome = {} }) {
  return <CliWorkspace backToHome={backToHome} HomeComponent={CliAgent} />;
}
