/** Contract-aligned Ingestion Studio / HITL constants (UI guidelines §3–§4). */

export const INGEST_STAGES = [
  {
    stage_id: "run.queued",
    chapter: "Preparing your run",
    display_name: "Ingestion queued",
  },
  {
    stage_id: "run.validated",
    chapter: "Preparing your run",
    display_name: "Scope confirmed",
  },
  {
    stage_id: "context.frozen",
    chapter: "Preparing your run",
    display_name: "Knowledge context locked",
  },
  {
    stage_id: "dependencies.ready",
    chapter: "Preparing your run",
    display_name: "AI services ready",
  },
  {
    stage_id: "documents.parsed",
    chapter: "Understanding your documents",
    display_name: "Sources being read",
  },
  {
    stage_id: "blocks.prepared",
    chapter: "Understanding your documents",
    display_name: "Content organized",
  },
  {
    stage_id: "privacy.applied",
    chapter: "Understanding your documents",
    display_name: "Privacy safeguards applied",
  },
  {
    stage_id: "lane2.pass1",
    chapter: "Understanding your documents",
    display_name: "Document intent understood",
  },
  {
    stage_id: "lane2.pass2",
    chapter: "Building connected knowledge",
    display_name: "Business knowledge extracted",
  },
  {
    stage_id: "ontology.admission",
    chapter: "Building connected knowledge",
    display_name: "Ontology alignment checked",
  },
  {
    stage_id: "entity.mapping",
    chapter: "Building connected knowledge",
    display_name: "Knowledge matched to your graph",
  },
  {
    stage_id: "relationship.resolution",
    chapter: "Building connected knowledge",
    display_name: "Connections explored",
  },
  {
    stage_id: "admission.plan",
    chapter: "Building connected knowledge",
    display_name: "Admission decisions prepared",
  },
  {
    stage_id: "stores.write",
    chapter: "Publishing and reporting",
    display_name: "Knowledge published",
  },
  {
    stage_id: "run.verify_report",
    chapter: "Publishing and reporting",
    display_name: "Run evidence ready",
  },
];

export const JOB_STATUS = {
  SUBMITTED: "SUBMITTED",
  QUEUED: "QUEUED",
  VALIDATING: "VALIDATING",
  RUNNING: "RUNNING",
  RETRY_WAIT: "RETRY_WAIT",
  CANCEL_REQUESTED: "CANCEL_REQUESTED",
  CANCELLED: "CANCELLED",
  COMPLETED: "COMPLETED",
  COMPLETED_WITH_REVIEW_PENDING: "COMPLETED_WITH_REVIEW_PENDING",
  FAILED: "FAILED",
};

export const STAGE_STATUS = {
  PENDING: "PENDING",
  RUNNING: "RUNNING",
  RETRY_WAIT: "RETRY_WAIT",
  SUCCEEDED: "SUCCEEDED",
  SKIPPED: "SKIPPED",
  FAILED: "FAILED",
};

export const DOCUMENT_NATURES = [
  {
    value: "qe_assets",
    label: "QE assets",
    description: "Quality-engineering and test evidence documents",
  },
  {
    value: "technology_artifacts",
    label: "Technology artefacts",
    description: "Architecture, design, and implementation artefacts",
  },
];

export const REVIEW_POLICIES = [
  {
    value: "review_all",
    label: "Review all",
    description:
      "Every eligible admission decision is queued for human review before write.",
  },
  {
    value: "review_ambiguous",
    label: "Review ambiguous",
    description:
      "Only ambiguous or low-confidence decisions enter HITL; clear matches may auto-write.",
  },
  {
    value: "auto_write",
    label: "Skip review",
    description:
      "Eligible decisions write automatically. Scope, ontology, and triple constraints still apply.",
  },
];

export const REVIEW_ACTIONS = [
  {
    value: "APPROVE_REUSE",
    label: "Reuse existing",
    tip: "Reuse a ranked candidate node as-is",
  },
  {
    value: "APPROVE_REUSE_WITH_ALIAS",
    label: "Reuse with alias",
    tip: "Reuse a candidate and attach an alias",
  },
  {
    value: "APPROVE_AS_NEW",
    label: "Approve as new",
    tip: "Admit as a distinct new node",
  },
  {
    value: "REJECT",
    label: "Reject",
    tip: "Reject this proposed admission",
  },
  {
    value: "LEAVE_UNRESOLVED",
    label: "Leave unresolved",
    tip: "Keep unresolved without writing",
  },
];

export const CHAPTERS = [
  "Preparing your run",
  "Understanding your documents",
  "Building connected knowledge",
  "Publishing and reporting",
];

/** Lucide icon key per handbook chapter (resolved in UI). */
export const CHAPTER_ICON_KEYS = {
  "Preparing your run": "ListChecks",
  "Understanding your documents": "FileSearch",
  "Building connected knowledge": "Network",
  "Publishing and reporting": "Rocket",
};

/**
 * Aggregate child stage statuses into a chapter-level status.
 * Priority: RUNNING > RETRY_WAIT > FAILED > PENDING > SKIPPED/SUCCEEDED mix → SUCCEEDED when all terminal-ok.
 */
export function chapterAggregateStatus(stages = []) {
  if (!stages.length) return STAGE_STATUS.PENDING;
  if (stages.some((s) => s.status === STAGE_STATUS.RUNNING)) {
    return STAGE_STATUS.RUNNING;
  }
  if (stages.some((s) => s.status === STAGE_STATUS.RETRY_WAIT)) {
    return STAGE_STATUS.RETRY_WAIT;
  }
  if (stages.some((s) => s.status === STAGE_STATUS.FAILED)) {
    return STAGE_STATUS.FAILED;
  }
  if (stages.some((s) => s.status === STAGE_STATUS.PENDING)) {
    return STAGE_STATUS.PENDING;
  }
  if (stages.every((s) => s.status === STAGE_STATUS.SKIPPED)) {
    return STAGE_STATUS.SKIPPED;
  }
  return STAGE_STATUS.SUCCEEDED;
}

export function findActiveChapter(stages = [], currentStageId) {
  const running = stages.find((s) => s.status === STAGE_STATUS.RUNNING);
  if (running?.chapter) return running.chapter;
  if (currentStageId) {
    const current = stages.find((s) => s.stage_id === currentStageId);
    if (current?.chapter) return current.chapter;
  }
  const incomplete = stages.find(
    (s) =>
      s.status === STAGE_STATUS.PENDING ||
      s.status === STAGE_STATUS.RETRY_WAIT ||
      s.status === STAGE_STATUS.FAILED
  );
  if (incomplete?.chapter) return incomplete.chapter;
  return CHAPTERS[0];
}

export function stageDisplayName(stageId) {
  const found = INGEST_STAGES.find((s) => s.stage_id === stageId);
  return found?.display_name || stageId || "—";
}

export function decorateJobStages(stages = []) {
  const decorated = stages.map((stage) => {
    const known = INGEST_STAGES.find((item) => item.stage_id === stage.stage_id);
    return {
      ...stage,
      chapter: stage.chapter || known?.chapter || "",
      display_name: stage.display_name || known?.display_name || stage.stage_id,
    };
  });
  const runningIndexes = decorated
    .map((stage, index) => ({ index, order: stageOrder(stage.stage_id) }))
    .filter((item) => decorated[item.index].status === STAGE_STATUS.RUNNING);
  if (runningIndexes.length <= 1) return decorated;
  const current = runningIndexes.reduce((latest, item) =>
    item.order > latest.order ? item : latest
  );
  return decorated.map((stage, index) => {
    if (stage.status !== STAGE_STATUS.RUNNING || index === current.index) return stage;
    if (stageOrder(stage.stage_id) < current.order) {
      return { ...stage, status: STAGE_STATUS.SUCCEEDED };
    }
    return stage;
  });
}

function stageOrder(stageId) {
  const index = INGEST_STAGES.findIndex((stage) => stage.stage_id === stageId);
  return index === -1 ? Number.MAX_SAFE_INTEGER : index;
}

export function documentNatureLabel(value) {
  return DOCUMENT_NATURES.find((n) => n.value === value)?.label || value || "—";
}

export function reviewPolicyLabel(value) {
  return REVIEW_POLICIES.find((p) => p.value === value)?.label || value || "—";
}

export function jobStatusLabel(status) {
  const map = {
    [JOB_STATUS.SUBMITTED]: "Submitted",
    [JOB_STATUS.QUEUED]: "Queued",
    [JOB_STATUS.VALIDATING]: "Validating",
    [JOB_STATUS.RUNNING]: "Running",
    [JOB_STATUS.RETRY_WAIT]: "Retry wait",
    [JOB_STATUS.CANCEL_REQUESTED]: "Cancel requested",
    [JOB_STATUS.CANCELLED]: "Cancelled",
    CANCELED: "Cancelled",
    STOPPED: "Stopped",
    [JOB_STATUS.COMPLETED]: "Completed",
    [JOB_STATUS.COMPLETED_WITH_REVIEW_PENDING]: "Awaiting review",
    [JOB_STATUS.FAILED]: "Failed",
  };
  return map[status] || status || "—";
}

export function jobStatusChipClass(status) {
  const value = String(status || "").trim().toUpperCase();
  if (value === JOB_STATUS.COMPLETED) return "ff-chip-green";
  if (value === JOB_STATUS.COMPLETED_WITH_REVIEW_PENDING) return "ff-chip-review";
  if (
    value === JOB_STATUS.RUNNING ||
    value === JOB_STATUS.VALIDATING ||
    value === JOB_STATUS.QUEUED ||
    value === JOB_STATUS.SUBMITTED ||
    value === JOB_STATUS.RETRY_WAIT
  ) {
    return "ff-chip-blue";
  }
  if (
    value === JOB_STATUS.FAILED ||
    value === JOB_STATUS.CANCELLED ||
    value === "CANCELED" ||
    value === "STOPPED"
  ) {
    return "ff-chip-red";
  }
  if (value === JOB_STATUS.CANCEL_REQUESTED) return "ff-chip-amber";
  return "ff-chip-gray";
}

export function stageStatusClass(status) {
  if (status === STAGE_STATUS.SUCCEEDED) return "is-succeeded";
  if (status === STAGE_STATUS.RUNNING) return "is-running";
  if (status === STAGE_STATUS.FAILED) return "is-failed";
  if (status === STAGE_STATUS.SKIPPED) return "is-skipped";
  if (status === STAGE_STATUS.RETRY_WAIT) return "is-retry";
  return "is-pending";
}

export function buildStageSnapshots(currentIndex, overrides = {}) {
  const now = new Date().toISOString();
  return INGEST_STAGES.map((stage, idx) => {
    const override = overrides[stage.stage_id] || {};
    let status = STAGE_STATUS.PENDING;
    if (idx < currentIndex) status = STAGE_STATUS.SUCCEEDED;
    else if (idx === currentIndex) status = STAGE_STATUS.RUNNING;
    return {
      stage_id: stage.stage_id,
      display_name: stage.display_name,
      chapter: stage.chapter,
      status,
      skip_reason: null,
      started_at: idx <= currentIndex ? now : null,
      updated_at: now,
      completed_at: idx < currentIndex ? now : null,
      attempt: 1,
      progress: idx <= currentIndex ? { completed: idx + 1, total: 15 } : {},
      checkpoint_id: idx < currentIndex ? `cp-${stage.stage_id}` : null,
      error: null,
      ...override,
    };
  });
}
