import React, { useEffect, useMemo, useState } from "react";
import Accordion from "@mui/material/Accordion";
import AccordionDetails from "@mui/material/AccordionDetails";
import AccordionSummary from "@mui/material/AccordionSummary";
import Chip from "@mui/material/Chip";
import Step from "@mui/material/Step";
import StepLabel from "@mui/material/StepLabel";
import Stepper from "@mui/material/Stepper";
import Tooltip from "@mui/material/Tooltip";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import {
  Check,
  Circle,
  Clock,
  FileSearch,
  ListChecks,
  Loader2,
  Minus,
  Network,
  Rocket,
  X,
} from "lucide-react";
import {
  CHAPTERS,
  CHAPTER_ICON_KEYS,
  STAGE_STATUS,
  chapterAggregateStatus,
  findActiveChapter,
  stageStatusClass,
} from "../../ingestStudioConstants";

const CHAPTER_ICONS = {
  ListChecks,
  FileSearch,
  Network,
  Rocket,
};

function statusLabel(status) {
  if (status === STAGE_STATUS.SUCCEEDED) return "Succeeded";
  if (status === STAGE_STATUS.RUNNING) return "Running";
  if (status === STAGE_STATUS.FAILED) return "Failed";
  if (status === STAGE_STATUS.SKIPPED) return "Skipped";
  if (status === STAGE_STATUS.RETRY_WAIT) return "Retry wait";
  return "Pending";
}

function chipColor(status) {
  if (status === STAGE_STATUS.SUCCEEDED) return "success";
  if (status === STAGE_STATUS.RUNNING) return "info";
  if (status === STAGE_STATUS.FAILED) return "error";
  if (status === STAGE_STATUS.RETRY_WAIT) return "warning";
  return "default";
}

function StageStepIcon({ status }) {
  const cls = `ff-pipeline-step-icon ${stageStatusClass(status)}`;
  if (status === STAGE_STATUS.SUCCEEDED) {
    return (
      <span className={cls}>
        <Check size={14} strokeWidth={2.5} />
      </span>
    );
  }
  if (status === STAGE_STATUS.RUNNING) {
    return (
      <span className={cls}>
        <Loader2 size={14} strokeWidth={2.5} className="ff-pipeline-spin" />
      </span>
    );
  }
  if (status === STAGE_STATUS.FAILED) {
    return (
      <span className={cls}>
        <X size={14} strokeWidth={2.5} />
      </span>
    );
  }
  if (status === STAGE_STATUS.SKIPPED) {
    return (
      <span className={cls}>
        <Minus size={14} strokeWidth={2.5} />
      </span>
    );
  }
  if (status === STAGE_STATUS.RETRY_WAIT) {
    return (
      <span className={cls}>
        <Clock size={14} strokeWidth={2.5} />
      </span>
    );
  }
  return (
    <span className={cls}>
      <Circle size={12} strokeWidth={2} />
    </span>
  );
}

function ChapterOverviewIcon({ chapter, status }) {
  const key = CHAPTER_ICON_KEYS[chapter] || "ListChecks";
  const Icon = CHAPTER_ICONS[key] || ListChecks;
  return (
    <span className={`ff-pipeline-chapter-icon ${stageStatusClass(status)}`}>
      {status === STAGE_STATUS.RUNNING ? (
        <Loader2 size={18} className="ff-pipeline-spin" />
      ) : status === STAGE_STATUS.SUCCEEDED ? (
        <Check size={18} strokeWidth={2.5} />
      ) : status === STAGE_STATUS.FAILED ? (
        <X size={18} strokeWidth={2.5} />
      ) : (
        <Icon size={18} strokeWidth={2} />
      )}
    </span>
  );
}

function StoreSplit({ stage, partialWriteSummary }) {
  const weaviate =
    stage?.progress?.weaviate || partialWriteSummary?.weaviate || {};
  const neo4j = stage?.progress?.neo4j || partialWriteSummary?.neo4j || {};
  return (
    <div className="ff-store-split ff-pipeline-store-split">
      <div>
        <strong>Weaviate</strong>
        <span>
          {weaviate.status || "—"} · {weaviate.objects ?? "—"} objects
        </span>
      </div>
      <div>
        <strong>Neo4j</strong>
        <span>
          {neo4j.status || "—"} · {neo4j.nodes ?? "—"} nodes /{" "}
          {neo4j.relationships ?? "—"} rels
        </span>
      </div>
    </div>
  );
}

function stageDetailText(stage) {
  if (stage.error?.message) return null;
  if (stage.skip_reason) return `Skip: ${stage.skip_reason}`;
  if (stage.status === STAGE_STATUS.PENDING) {
    return "Waiting for earlier stages to complete.";
  }
  if (stage.status === STAGE_STATUS.RUNNING) {
    return "In progress — checkpoint updates as recoverable units finish.";
  }
  if (stage.status === STAGE_STATUS.RETRY_WAIT) {
    return "Automatic retry scheduled from the last safe checkpoint.";
  }
  if (stage.status === STAGE_STATUS.SUCCEEDED) {
    return "Completed and checkpointed for this run.";
  }
  return null;
}

export default function IngestPipelineTimeline({
  stages = [],
  currentStageId,
  partialWriteSummary = {},
}) {
  const stagesByChapter = useMemo(() => {
    const map = {};
    CHAPTERS.forEach((c) => {
      map[c] = [];
    });
    stages.forEach((s) => {
      const key = s.chapter || CHAPTERS[0];
      if (!map[key]) map[key] = [];
      map[key].push(s);
    });
    return map;
  }, [stages]);

  const chapterStatuses = useMemo(
    () =>
      CHAPTERS.map((chapter) => ({
        chapter,
        status: chapterAggregateStatus(stagesByChapter[chapter] || []),
      })),
    [stagesByChapter]
  );

  const activeChapter = useMemo(
    () => findActiveChapter(stages, currentStageId),
    [stages, currentStageId]
  );

  const activeIndex = Math.max(0, CHAPTERS.indexOf(activeChapter));
  const [selectedChapter, setSelectedChapter] = useState(activeChapter);
  const [revealedUntil, setRevealedUntil] = useState(activeIndex);

  useEffect(() => {
    setSelectedChapter(activeChapter);
    setRevealedUntil((current) => Math.max(current, activeIndex));
  }, [activeChapter, activeIndex]);

  const overviewActiveStep = Math.max(
    0,
    CHAPTERS.findIndex((c) => c === selectedChapter)
  );

  const openChapter = (chapter) => {
    const index = CHAPTERS.indexOf(chapter);
    setRevealedUntil((current) => Math.max(current, index));
    setSelectedChapter((current) => (current === chapter ? "" : chapter));
  };

  const visibleChapters = chapterStatuses.slice(0, revealedUntil + 1);

  return (
    <div className="ff-pipeline-timeline">
      <div className="ff-pipeline-overview">
        <p className="ff-pipeline-overview-hint">
          Click a chapter to open its stages
        </p>
        <Stepper
          activeStep={overviewActiveStep}
          alternativeLabel
          nonLinear
          className="ff-pipeline-overview-stepper"
        >
          {chapterStatuses.map(({ chapter, status }, idx) => {
            const selected = chapter === selectedChapter;
            return (
              <Step
                key={chapter}
                completed={status === STAGE_STATUS.SUCCEEDED}
                active={status === STAGE_STATUS.RUNNING || selected}
              >
                <Tooltip title={`${chapter} · ${statusLabel(status)}`} arrow>
                  <StepLabel
                    className={`ff-pipeline-overview-label ${stageStatusClass(
                      status
                    )}${selected ? " is-selected" : ""}`}
                    onClick={() => openChapter(chapter)}
                    StepIconComponent={() => (
                      <ChapterOverviewIcon chapter={chapter} status={status} />
                    )}
                  >
                    <span className="ff-pipeline-overview-title">
                      {idx + 1}. {chapter}
                    </span>
                    <span className="ff-pipeline-overview-status">
                      {statusLabel(status)}
                    </span>
                  </StepLabel>
                </Tooltip>
              </Step>
            );
          })}
        </Stepper>
      </div>

      <div className="ff-pipeline-accordions">
        {visibleChapters.map(({ chapter, status }, idx) => {
          const chapterStages = stagesByChapter[chapter] || [];
          const iconKey = CHAPTER_ICON_KEYS[chapter] || "ListChecks";
          const ChapterIcon = CHAPTER_ICONS[iconKey] || ListChecks;
          const expanded = selectedChapter === chapter;
          return (
            <Accordion
              key={chapter}
              expanded={expanded}
              onChange={() => openChapter(chapter)}
              className={`ff-pipeline-accordion ${stageStatusClass(status)}`}
              disableGutters
              elevation={0}
            >
              <AccordionSummary
                expandIcon={<ExpandMoreIcon />}
                className="ff-pipeline-accordion-summary"
              >
                <span
                  className={`ff-pipeline-chapter-icon ${stageStatusClass(
                    status
                  )}`}
                >
                  <ChapterIcon size={16} strokeWidth={2} />
                </span>
                <span className="ff-pipeline-accordion-titles">
                  <strong>
                    Chapter {idx + 1}: {chapter}
                  </strong>
                  <span>
                    {chapterStages.length} stage
                    {chapterStages.length === 1 ? "" : "s"}
                  </span>
                </span>
                <Chip
                  size="small"
                  label={statusLabel(status)}
                  color={chipColor(status)}
                  variant={
                    status === STAGE_STATUS.PENDING ? "outlined" : "filled"
                  }
                  className="ff-pipeline-status-chip"
                />
              </AccordionSummary>
              <AccordionDetails className="ff-pipeline-accordion-details">
                {chapterStages.length === 0 ? (
                  <p className="ff-muted-note">No stages in this chapter.</p>
                ) : (
                  <ol className="ff-pipeline-stage-stream">
                    {chapterStages.map((stage) => {
                      const detail = stageDetailText(stage);
                      return (
                        <li
                          key={stage.stage_id}
                          className={`ff-pipeline-stage-row ${stageStatusClass(
                            stage.status
                          )}`}
                        >
                          <StageStepIcon status={stage.status} />
                          <div className="ff-pipeline-stage-copy">
                            <span className="ff-pipeline-stage-name">
                              {stage.display_name}
                            </span>
                            <span className="ff-pipeline-stage-meta">
                              <span>Attempt {stage.attempt ?? 1}</span>
                              {stage.started_at ? (
                                <span>
                                  Started{" "}
                                  {new Date(stage.started_at).toLocaleString()}
                                </span>
                              ) : null}
                              {stage.completed_at &&
                              stage.status === STAGE_STATUS.SUCCEEDED ? (
                                <span>
                                  Done{" "}
                                  {new Date(stage.completed_at).toLocaleString()}
                                </span>
                              ) : null}
                            </span>
                            {stage.error?.message ? (
                              <p className="ff-stage-error">{stage.error.message}</p>
                            ) : null}
                            {detail ? (
                              <p className="ff-pipeline-stage-detail">{detail}</p>
                            ) : null}
                            {stage.stage_id === "stores.write" ? (
                              <StoreSplit
                                stage={stage}
                                partialWriteSummary={partialWriteSummary}
                              />
                            ) : null}
                          </div>
                          <Chip
                            size="small"
                            label={statusLabel(stage.status)}
                            color={chipColor(stage.status)}
                            variant={
                              stage.status === STAGE_STATUS.PENDING
                                ? "outlined"
                                : "filled"
                            }
                            className="ff-pipeline-status-chip"
                          />
                        </li>
                      );
                    })}
                  </ol>
                )}
              </AccordionDetails>
            </Accordion>
          );
        })}
      </div>
    </div>
  );
}
