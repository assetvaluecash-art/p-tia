import React, { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Check,
  CircleCheck,
  FileText,
  LoaderCircle,
  Maximize2,
  Minimize2,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightOpen,
  Plus,
  ScanSearch,
  Upload,
  Workflow,
  X,
} from "lucide-react";
import { showAlert } from "../../../../common/AlertMessage";
import { streamBddSwaggerApiContract } from "../bddService";
import BddOutputPanel from "./BddOutputPanel";
import "../../CLI/CliWorkspace/CliIngest.css";

const ICON_STROKE = 1.8;
const PANEL_WIDTHS = { input: 25, trace: 30, output: 45 };

const INPUT_SWAGGER_URL = "swagger_url";
const INPUT_JSON_UPLOAD = "json_upload";

const MODE_DEFAULT = "default_api_scenario";
const MODE_CUSTOM_E2E = "custom_e2e_api_scenario";

const PHASE_ID_BY_MODE = {
  [MODE_DEFAULT]: 1,
  [MODE_CUSTOM_E2E]: 2,
};

const CONTEXT_EXTENSIONS = [".csv", ".xlsx", ".xls"];
const JSON_EXTENSIONS = [".json"];
const FLOW_EXTENSIONS = [".txt"];

function BddIcon({ icon: Icon, className = "", ...props }) {
  return (
    <Icon
      className={`cli-ingest-icon ${className}`.trim()}
      strokeWidth={ICON_STROKE}
      aria-hidden="true"
      {...props}
    />
  );
}

function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getFileExtension(name = "") {
  const idx = String(name).lastIndexOf(".");
  return idx >= 0 ? String(name).slice(idx).toLowerCase() : "";
}

function FileDropzone({
  id,
  file,
  hot,
  disabled,
  accept,
  hint,
  onHot,
  onFiles,
  onClear,
}) {
  return (
    <div
      className={`cli-ingest-dropzone d-flex flex-column align-items-center gap-2 ${
        hot ? "hot" : ""
      } ${file ? "has-file" : ""} ${disabled ? "is-locked" : ""}`}
      onDragOver={(e) => {
        e.preventDefault();
        onHot(true);
      }}
      onDragLeave={() => onHot(false)}
      onDrop={(e) => {
        e.preventDefault();
        onHot(false);
        if (!disabled) onFiles(e.dataTransfer.files);
      }}
      onClick={() => {
        if (!disabled) document.getElementById(id)?.click();
      }}
    >
      {file ? (
        <div className="cli-ingest-file-chip d-flex align-items-center w-100">
          <span className="cli-ingest-file-chip-icon d-inline-flex align-items-center justify-content-center">
            <BddIcon icon={FileText} />
          </span>
          <div className="cli-ingest-file-chip-meta min-w-0">
            <div className="cli-ingest-file-chip-name">{file.name}</div>
            <div className="cli-ingest-file-chip-hint">
              {disabled
                ? formatFileSize(file.size)
                : [formatFileSize(file.size), "Click to replace"]
                    .filter(Boolean)
                    .join(" · ")}
            </div>
          </div>
          {disabled ? null : (
            <button
              type="button"
              className="cli-ingest-file-remove d-inline-flex align-items-center justify-content-center"
              aria-label={`Remove ${file.name}`}
              title="Remove file"
              onClick={onClear}
            >
              <BddIcon icon={X} />
            </button>
          )}
        </div>
      ) : (
        <>
          <BddIcon icon={Upload} />
          <span>{hint}</span>
        </>
      )}
      <input
        id={id}
        type="file"
        accept={accept}
        hidden
        disabled={disabled}
        onChange={(e) => onFiles(e.target.files)}
      />
    </div>
  );
}

export default function BddIngestPanel({ onBack }) {
  const [inputSource, setInputSource] = useState(INPUT_SWAGGER_URL);
  const [swaggerUrl, setSwaggerUrl] = useState("");
  const [jsonFile, setJsonFile] = useState(null);
  const [jsonHot, setJsonHot] = useState(false);

  const [generationMode, setGenerationMode] = useState(MODE_DEFAULT);
  const [contextFile, setContextFile] = useState(null);
  const [contextHot, setContextHot] = useState(false);
  const [flowFile, setFlowFile] = useState(null);
  const [flowHot, setFlowHot] = useState(false);

  const [phase, setPhase] = useState("idle"); // idle | running | done | failed
  const [traceSteps, setTraceSteps] = useState([]);
  const [activeStepId, setActiveStepId] = useState("");
  const [outputResponse, setOutputResponse] = useState(null);
  const [outputFullscreen, setOutputFullscreen] = useState(false);
  const [open, setOpen] = useState({
    input: true,
    trace: true,
    output: true,
  });
  const abortRef = useRef(null);
  const completedRef = useRef(false);

  useEffect(() => {
    return () => {
      abortRef.current?.abort?.();
    };
  }, []);

  useEffect(() => {
    if (!outputFullscreen) return undefined;
    const original = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event) => {
      if (event.key === "Escape") setOutputFullscreen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = original;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [outputFullscreen]);

  const inputsDisabled = phase === "running" || phase === "done";
  const isCustomE2e = generationMode === MODE_CUSTOM_E2E;

  const hasPrimaryInput =
    inputSource === INPUT_SWAGGER_URL
      ? Boolean(swaggerUrl.trim())
      : Boolean(jsonFile);

  const canStart =
    (phase === "idle" || phase === "failed") &&
    hasPrimaryInput &&
    Boolean(contextFile) &&
    (!isCustomE2e || Boolean(flowFile));

  const resetInput = (id) => {
    const el = document.getElementById(id);
    if (el) el.value = "";
  };

  const clearFailedState = () => {
    if (phase !== "failed") return;
    setPhase("idle");
    setActiveStepId("");
    setOutputResponse(null);
  };

  const handleInputSourceChange = (value) => {
    clearFailedState();
    setInputSource(value);
    setSwaggerUrl("");
    setJsonFile(null);
    setJsonHot(false);
    resetInput("bdd-json-file-input");
  };

  const handleGenerationModeChange = (value) => {
    clearFailedState();
    setGenerationMode(value);
    if (value !== MODE_CUSTOM_E2E) {
      setFlowFile(null);
      setFlowHot(false);
      resetInput("bdd-flow-file-input");
    }
  };

  const pickFile = ({ list, allowed, message, resetId, setter }) => {
    const next = list?.[0] || null;
    if (!next) {
      setter(null);
      return;
    }
    if (!allowed.includes(getFileExtension(next.name))) {
      showAlert(message);
      resetInput(resetId);
      return;
    }
    clearFailedState();
    setter(next);
  };

  const clearFile = (e, setter, hotSetter, resetId) => {
    e?.stopPropagation?.();
    e?.preventDefault?.();
    if (inputsDisabled) return;
    clearFailedState();
    setter(null);
    hotSetter(false);
    resetInput(resetId);
  };

  const togglePanel = (key) => {
    setOpen((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      if (!next.input && !next.trace && !next.output) {
        next[key] = true;
      }
      return next;
    });
  };

  const applyStreamPayload = (payload) => {
    if (!payload || typeof payload !== "object") return;

    const history = Array.isArray(payload.history) ? payload.history : null;
    if (history) {
      setTraceSteps(
        history.map((item, index) => ({
          id: item.step || `step-${index}`,
          title: item.message || item.status || item.step || `Step ${index + 1}`,
          step: item.step || "",
        })),
      );
    } else if (payload.step || payload.message || payload.status) {
      const id = payload.step || payload.message || payload.status;
      setTraceSteps((prev) => {
        if (prev.some((step) => step.id === id)) return prev;
        return [
          ...prev,
          {
            id,
            title: payload.message || payload.status || payload.step,
            step: payload.step || "",
          },
        ];
      });
    }

    if (payload.step) setActiveStepId(payload.step);

    const hasResultApis =
      Array.isArray(payload?.data?.result?.apis) ||
      Array.isArray(payload?.result?.apis);
    if (hasResultApis || payload.type === "response") {
      setOutputResponse(payload);
    }

    const type = String(payload.type || "").toLowerCase();
    const status = String(payload.status || "").toLowerCase();
    if (
      ["failed", "error"].includes(type) ||
      ["failed", "error"].includes(status) ||
      payload.error
    ) {
      completedRef.current = true;
      setPhase("failed");
      setActiveStepId("");
    } else if (
      ["complete", "completed", "done", "result", "final", "response"].includes(
        type,
      ) ||
      ["completed", "complete", "done", "success"].includes(status) ||
      hasResultApis
    ) {
      completedRef.current = true;
      setPhase("done");
      setActiveStepId("");
    }
  };

  const startGeneration = async () => {
    if (!canStart) return;

    abortRef.current?.abort?.();
    const controller = new AbortController();
    abortRef.current = controller;
    completedRef.current = false;

    setPhase("running");
    setTraceSteps([]);
    setActiveStepId("");
    setOutputResponse(null);
    setOpen({ input: true, trace: true, output: true });

    try {
      await streamBddSwaggerApiContract(
        {
          businessTestExcel: contextFile,
          phaseId: PHASE_ID_BY_MODE[generationMode] ?? 1,
          swaggerUrl:
            inputSource === INPUT_SWAGGER_URL ? swaggerUrl.trim() : "",
          swaggerJson:
            inputSource === INPUT_JSON_UPLOAD ? jsonFile : null,
          apiFlowDefinition: isCustomE2e ? flowFile : null,
        },
        {
          signal: controller.signal,
          onProgress: applyStreamPayload,
          onComplete: (payload) => {
            applyStreamPayload(payload);
            if (!completedRef.current) {
              completedRef.current = true;
              setPhase("done");
              setActiveStepId("");
            }
          },
        },
      );

      if (!completedRef.current) {
        setPhase("done");
        setActiveStepId("");
      }
    } catch (error) {
      if (error?.name === "AbortError") return;
      setPhase("failed");
      setActiveStepId("");
      showAlert(error?.message || "Failed to process API specification");
    }
  };

  const canNewRun = phase !== "running";

  const handleNewRun = () => {
    if (!canNewRun) return;
    abortRef.current?.abort?.();
    abortRef.current = null;
    completedRef.current = false;

    setInputSource(INPUT_SWAGGER_URL);
    setSwaggerUrl("");
    setJsonFile(null);
    setJsonHot(false);
    setGenerationMode(MODE_DEFAULT);
    setContextFile(null);
    setContextHot(false);
    setFlowFile(null);
    setFlowHot(false);
    resetInput("bdd-json-file-input");
    resetInput("bdd-context-file-input");
    resetInput("bdd-flow-file-input");

    setPhase("idle");
    setTraceSteps([]);
    setActiveStepId("");
    setOutputResponse(null);
    setOutputFullscreen(false);
    setOpen({ input: true, trace: true, output: true });
  };

  // Match CLI status wording
  const statusLabel =
    phase === "running"
      ? "Running"
      : phase === "failed"
        ? "Failed"
        : phase === "done"
          ? "Completed"
          : "Ready";
  const statusTone =
    phase === "running"
      ? "run"
      : phase === "failed"
        ? "err"
        : phase === "done"
          ? "ok"
          : "";

  return (
    <div className="cli-ingest-root cli-ingest d-flex flex-column overflow-hidden">
      <header className="cli-ingest-topbar d-flex align-items-center justify-content-between">
        <div className="cli-ingest-topbar-left d-flex align-items-center min-w-0">
          {onBack ? (
            <button
              type="button"
              className="cli-ingest-icon-btn d-flex align-items-center justify-content-center"
              onClick={onBack}
              title="Back to Agentic Workflow"
            >
              <BddIcon icon={ArrowLeft} />
            </button>
          ) : null}
          <div className="cli-ingest-topbar-icon d-inline-flex align-items-center justify-content-center">
            <BddIcon icon={Workflow} />
          </div>
          <div className="cli-ingest-topbar-text min-w-0 overflow-hidden">
            <div className="cli-ingest-topbar-title">API Test Design Agent</div>
            <div className="cli-ingest-topbar-sub">
           Generate contract-driven API BDD scenarios and API contracts
            </div>
          </div>
        </div>
        <div className="cli-ingest-topbar-actions d-inline-flex align-items-center">
          <button
            type="button"
            className="cli-ingest-new-run-btn d-inline-flex align-items-center"
            onClick={handleNewRun}
            disabled={!canNewRun}
            title={
              canNewRun
                ? "Start a new run"
                : "Unavailable while processing"
            }
          >
            <BddIcon icon={Plus} />
            New Run
          </button>
          <span
            className={`cli-ingest-status-pill d-inline-flex align-items-center ${statusTone}`}
          >
            {statusLabel}
          </span>
        </div>
      </header>

      <div className="cli-ingest-workspace d-flex overflow-hidden">
        {/* INPUT */}
        <section
          className={`cli-ingest-panel d-flex flex-column min-w-0 overflow-hidden ${
            open.input ? "" : "is-collapsed"
          }`}
          style={open.input ? { flex: `${PANEL_WIDTHS.input} 1 0` } : undefined}
        >
          <div className="cli-ingest-panel-header d-flex align-items-center justify-content-between min-w-0">
            <div className="cli-ingest-panel-heading d-flex align-items-center min-w-0">
              <span className="cli-ingest-panel-badge d-inline-flex align-items-center justify-content-center">
                <BddIcon icon={Upload} />
              </span>
              <div className="min-w-0 overflow-hidden">
                <div className="cli-ingest-panel-title">API Test Design Input</div>
                <div className="cli-ingest-panel-sub">
                  Provide API specifications, test data and scenario requirements.
                </div>
              </div>
            </div>
            <button
              type="button"
              className="cli-ingest-collapse-btn d-inline-flex align-items-center justify-content-center"
              aria-label="Hide Input column"
              aria-expanded="true"
              title="Hide Input column"
              onClick={() => togglePanel("input")}
            >
              <BddIcon icon={PanelLeftClose} />
            </button>
          </div>

          <div className="cli-ingest-panel-body w-100">
            <div className="cli-ingest-field">
              <label htmlFor="bdd-input-source">API Specification Source</label>
              <select
                id="bdd-input-source"
                className="w-100"
                value={inputSource}
                onChange={(e) => handleInputSourceChange(e.target.value)}
                disabled={inputsDisabled}
              >
                <option value={INPUT_SWAGGER_URL}>Swagger URL</option>
                <option value={INPUT_JSON_UPLOAD}>Swagger JSON Upload</option>
              </select>
            </div>

            {inputSource === INPUT_SWAGGER_URL ? (
              <div className="cli-ingest-field">
                <label htmlFor="bdd-swagger-url">Swagger URL</label>
                <input
                  id="bdd-swagger-url"
                  type="text"
                  className="w-100"
                  value={swaggerUrl}
                  placeholder="https://example.com/v3/api-docs"
                  disabled={inputsDisabled}
                  onChange={(e) => {
                    clearFailedState();
                    setSwaggerUrl(e.target.value);
                  }}
                />
              </div>
            ) : (
              <div className="cli-ingest-field">
                <label>Upload Swagger JSON</label>
                <FileDropzone
                  id="bdd-json-file-input"
                  file={jsonFile}
                  hot={jsonHot}
                  disabled={inputsDisabled}
                  accept=".json"
                  hint="Drag & drop a Swagger JSON file here, or click to browse."
                  onHot={setJsonHot}
                  onFiles={(list) =>
                    pickFile({
                      list,
                      allowed: JSON_EXTENSIONS,
                      message: "Only .json files are allowed",
                      resetId: "bdd-json-file-input",
                      setter: setJsonFile,
                    })
                  }
                  onClear={(e) =>
                    clearFile(e, setJsonFile, setJsonHot, "bdd-json-file-input")
                  }
                />
              </div>
            )}

            <div className="cli-ingest-field">
              <label htmlFor="bdd-generation-mode">
                Scenario Generation Mode
              </label>
              <select
                id="bdd-generation-mode"
                className="w-100"
                value={generationMode}
                onChange={(e) => handleGenerationModeChange(e.target.value)}
                disabled={inputsDisabled}
              >
                <option value={MODE_DEFAULT}>
                  Default API Scenario Generation
                </option>
                <option value={MODE_CUSTOM_E2E}>
                  Custom E2E API Scenario Generation
                </option>
              </select>
            </div>

            <div className="cli-ingest-field">
              <label>
                {isCustomE2e
                  ? "Business Test Data"
                  : "Business Test Data"}
              </label>
              <FileDropzone
                id="bdd-context-file-input"
                file={contextFile}
                hot={contextHot}
                disabled={inputsDisabled}
                accept=".csv,.xlsx,.xls"
                hint="Drag & drop a .csv, .xlsx, or .xls file here, or click to browse"
                onHot={setContextHot}
                onFiles={(list) =>
                  pickFile({
                    list,
                    allowed: CONTEXT_EXTENSIONS,
                    message: "Only .csv, .xlsx, or .xls files are allowed",
                    resetId: "bdd-context-file-input",
                    setter: setContextFile,
                  })
                }
                onClear={(e) =>
                  clearFile(
                    e,
                    setContextFile,
                    setContextHot,
                    "bdd-context-file-input",
                  )
                }
              />
            </div>

            {isCustomE2e ? (
              <div className="cli-ingest-field">
                <label>API Flow Definition Text File</label>
                <FileDropzone
                  id="bdd-flow-file-input"
                  file={flowFile}
                  hot={flowHot}
                  disabled={inputsDisabled}
                  accept=".txt"
                  hint="Drag & drop a .txt API flow definition file here, or click to browse"
                  onHot={setFlowHot}
                  onFiles={(list) =>
                    pickFile({
                      list,
                      allowed: FLOW_EXTENSIONS,
                      message: "Only .txt files are allowed",
                      resetId: "bdd-flow-file-input",
                      setter: setFlowFile,
                    })
                  }
                  onClear={(e) =>
                    clearFile(e, setFlowFile, setFlowHot, "bdd-flow-file-input")
                  }
                />
              </div>
            ) : null}

            <button
              type="button"
              className="cli-ingest-primary-btn w-100 d-flex align-items-center justify-content-center gap-2"
              disabled={!canStart}
              onClick={startGeneration}
              
            >
              <BddIcon icon={ScanSearch} />
              {phase === "running"
                ? "Processing.."
                : phase === "done"
                  ? "Completed"
                  : phase === "failed"
                    ? "Failed — retry"
                    : "Process API Specification"}
            </button>
          </div>

          <button
            type="button"
            className="cli-ingest-collapse-rail d-flex flex-column align-items-center"
            aria-hidden={open.input}
            aria-label="Show Input column"
            aria-expanded="false"
            title="Show Input column"
            onClick={() => togglePanel("input")}
          >
            <span className="cli-ingest-collapse-btn d-inline-flex align-items-center justify-content-center">
              <BddIcon icon={PanelLeftOpen} />
            </span>
            <span className="cli-ingest-rail-label">INPUT</span>
          </button>
        </section>

        {/* TRACE — blank for now */}
        <section
          className={`cli-ingest-panel cli-ingest-trace d-flex flex-column min-w-0 overflow-hidden ${
            open.trace ? "" : "is-collapsed"
          }`}
          style={open.trace ? { flex: `${PANEL_WIDTHS.trace} 1 0` } : undefined}
        >
          <div className="cli-ingest-panel-header d-flex align-items-center justify-content-between min-w-0">
            <div className="cli-ingest-panel-heading d-flex align-items-center min-w-0">
              <span className="cli-ingest-panel-badge d-inline-flex align-items-center justify-content-center">
                <BddIcon icon={Workflow} />
              </span>
              <div className="min-w-0 overflow-hidden">
                <div className="cli-ingest-panel-title">API Test Design Workflow</div>
                <div className="cli-ingest-panel-sub">
                  API specification processing, scenario generation and validation.
                </div>
              </div>
            </div>
            <div className="cli-ingest-header-actions d-flex align-items-center">
              {phase === "running" || phase === "done" || phase === "failed" ? (
                <span
                  className={`cli-ingest-status-pill d-inline-flex align-items-center ${statusTone}`}
                >
                  {statusLabel}
                </span>
              ) : null}
              <button
                type="button"
                className="cli-ingest-collapse-btn d-inline-flex align-items-center justify-content-center"
                aria-label="Hide Trace column"
                aria-expanded="true"
                title="Hide Trace column"
                onClick={() => togglePanel("trace")}
              >
                <BddIcon icon={PanelLeftClose} />
              </button>
            </div>
          </div>

          <div className="cli-ingest-panel-body w-100">
            {phase === "idle" && !traceSteps.length ? (
              <div className="cli-ingest-empty">
                Process the API specification to view workflow stages, scenario
                generation progress and validation status.
              </div>
            ) : phase === "failed" && !traceSteps.length ? (
              <div className="cli-ingest-empty d-flex flex-column align-items-center justify-content-center gap-2">
                <BddIcon icon={X} size={22} />
                <span>Generation failed before any workflow steps were reported.</span>
              </div>
            ) : phase === "done" && !traceSteps.length ? (
              <div className="cli-ingest-empty">
                Generation completed. No workflow steps were reported.
              </div>
            ) : !traceSteps.length ? (
              <div className="cli-ingest-empty d-flex flex-column align-items-center justify-content-center gap-2">
                <span className="cli-spin" aria-hidden="true">
                  <BddIcon icon={LoaderCircle} size={22} />
                </span>
                <span>Waiting for stream events…</span>
              </div>
            ) : (
              <div className="cli-ingest-steps is-timeline d-flex flex-column">
                {traceSteps.map((step, index) => {
                  const activeIndex = activeStepId
                    ? Math.max(
                        0,
                        traceSteps.findIndex(
                          (item) =>
                            item.id === activeStepId ||
                            item.step === activeStepId,
                        ),
                      )
                    : traceSteps.length - 1;
                  const isActive =
                    phase === "running" && index === activeIndex;
                  const isFailed =
                    phase === "failed" && index === traceSteps.length - 1;
                  const isDone =
                    phase === "done" ||
                    (!isActive && !isFailed && index < activeIndex) ||
                    (phase === "failed" && index < traceSteps.length - 1);

                  return (
                    <div
                      key={`${step.id}-${index}`}
                      className={`cli-ingest-step d-flex ${
                        isDone ? "done" : ""
                      } ${isActive ? "active" : ""} ${
                        isFailed ? "failed" : ""
                      }`}
                    >
                      <span className="cli-ingest-step-icon d-inline-flex align-items-center justify-content-center">
                        {isDone ? (
                          <BddIcon icon={Check} />
                        ) : isFailed ? (
                          <BddIcon icon={X} />
                        ) : isActive ? (
                          <span className="cli-spin" aria-hidden="true">
                            <BddIcon icon={LoaderCircle} />
                          </span>
                        ) : (
                          <BddIcon icon={Check} />
                        )}
                      </span>
                      <div className="cli-ingest-step-body min-w-0">
                        <div className="cli-ingest-step-title">{step.title}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <button
            type="button"
            className="cli-ingest-collapse-rail d-flex flex-column align-items-center"
            aria-hidden={open.trace}
            aria-label="Show Trace column"
            aria-expanded="false"
            title="Show Trace column"
            onClick={() => togglePanel("trace")}
          >
            <span className="cli-ingest-collapse-btn d-inline-flex align-items-center justify-content-center">
              <BddIcon icon={PanelLeftOpen} />
            </span>
            <span className="cli-ingest-rail-label">TRACE</span>
          </button>
        </section>

        {/* OUTPUT */}
        <section
          className={`cli-ingest-panel cli-ingest-output d-flex flex-column min-w-0 overflow-hidden ${
            open.output ? "" : "is-collapsed"
          } ${outputFullscreen ? "is-fullscreen" : ""}`}
          style={
            open.output && !outputFullscreen
              ? { flex: `${PANEL_WIDTHS.output} 1 0` }
              : undefined
          }
        >
          <div className="cli-ingest-panel-header d-flex align-items-center justify-content-between min-w-0">
            <div className="cli-ingest-panel-heading d-flex align-items-center min-w-0">
              <span className="cli-ingest-panel-badge d-inline-flex align-items-center justify-content-center">
                <BddIcon icon={CircleCheck} />
              </span>
              <div className="min-w-0 overflow-hidden">
                <div className="cli-ingest-panel-title">API Test Design Output</div>
                <div className="cli-ingest-panel-sub">
                  Generated BDD scenarios, API contracts and coverage summary.
                </div>
              </div>
            </div>
            <div className="cli-ingest-header-actions d-flex align-items-center">
              <button
                type="button"
                className="cli-ingest-collapse-btn d-inline-flex align-items-center justify-content-center"
                aria-label={
                  outputFullscreen ? "Exit full screen" : "Enter full screen"
                }
                title={outputFullscreen ? "Exit full screen" : "Full screen"}
                onClick={() => setOutputFullscreen((prev) => !prev)}
              >
                <BddIcon icon={outputFullscreen ? Minimize2 : Maximize2} />
              </button>
              {outputFullscreen ? null : (
                <button
                  type="button"
                  className="cli-ingest-collapse-btn d-inline-flex align-items-center justify-content-center"
                  aria-label="Hide Output column"
                  aria-expanded="true"
                  title="Hide Output column"
                  onClick={() => togglePanel("output")}
                >
                  <BddIcon icon={PanelLeftClose} />
                </button>
              )}
            </div>
          </div>

          <div className="cli-ingest-panel-body w-100">
            {phase === "running" && !outputResponse ? (
              <div className="cli-ingest-empty d-flex flex-column align-items-center justify-content-center gap-2">
                <span className="cli-spin" aria-hidden="true">
                  <BddIcon icon={LoaderCircle} size={22} />
                </span>
                <span>Generating API BDD output…</span>
              </div>
            ) : (
              <BddOutputPanel response={outputResponse} />
              // <BddOutputPanel response={[]} />
            )}
          </div>

          <button
            type="button"
            className="cli-ingest-collapse-rail d-flex flex-column align-items-center"
            aria-hidden={open.output}
            aria-label="Show Output column"
            aria-expanded="false"
            title="Show Output column"
            onClick={() => togglePanel("output")}
          >
            <span className="cli-ingest-collapse-btn d-inline-flex align-items-center justify-content-center">
              <BddIcon icon={PanelRightOpen} />
            </span>
            <span className="cli-ingest-rail-label">OUTPUT</span>
          </button>
        </section>
      </div>
    </div>
  );
}
