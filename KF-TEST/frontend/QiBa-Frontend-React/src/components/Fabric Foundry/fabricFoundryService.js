import getUserDataFromLocalStorage from "../LocalStorage/localStorageService";

const PULSE_URL = String(import.meta.env.VITE_PULSE || "").replace(/\/$/, "");

const JOBS_PREFIX = "/knowledge/v2";
const KNOWLEDGE_PREFIX = "/knowledge/foundry";

function getHeaders(json = true) {
  const { authToken } = getUserDataFromLocalStorage();
  const headers = { Accept: "application/json" };
  if (authToken) headers.Authorization = `Bearer ${authToken}`;
  if (json) headers["Content-Type"] = "application/json";
  return headers;
}

async function fetchJson(url, options = {}) {
  const isForm = typeof FormData !== "undefined" && options.body instanceof FormData;
  const response = await fetch(url, {
    ...options,
    headers: {
      ...getHeaders(options.body != null && !isForm),
      ...options.headers,
    },
  });

  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }

  if (!response.ok) {
    const detail =
      data && typeof data === "object" ? data.detail : null;
    const detailMessage =
      detail && typeof detail === "object"
        ? detail.message || detail.code
        : typeof detail === "string"
          ? detail
          : null;
    const message =
      (data && typeof data === "object" && data.message) ||
      detailMessage ||
      (typeof data === "string" ? data : null) ||
      (Array.isArray(detail)
        ? detail.map((d) => d.msg || JSON.stringify(d)).join("; ")
        : null) ||
      `HTTP ${response.status}`;
    const err = new Error(
      typeof message === "string" ? message : JSON.stringify(message)
    );
    err.status = response.status;
    err.data = data;
    throw err;
  }

  return data;
}

/** Customer Overview — always live, on the Pulse host. */
async function pulseRequest(path, options = {}) {
  return fetchJson(`${PULSE_URL}${KNOWLEDGE_PREFIX}${path}`, options);
}

/** Ingest, HITL, and reports use Pulse public paths under /knowledge/v2. */
function jobsRequest(path, options = {}) {
  return fetchJson(`${PULSE_URL}${JOBS_PREFIX}${path}`, options);
}

export function pickId(item) {
  if (item == null) return "";
  if (typeof item === "string" || typeof item === "number") return String(item);
  return String(
    item.industry_id ??
      item.ontology_id ??
      item.domain_id ??
      item.customer_id ??
      item.id ??
      item._id ??
      ""
  );
}

export function pickLabel(item, fallback = "—") {
  if (item == null) return fallback;
  if (typeof item === "string") return item;
  return (
    item.industry_name ??
    item.ontology_name ??
    item.domain_name ??
    item.customer_name ??
    item.label ??
    item.name ??
    item.title ??
    item.version ??
    (pickId(item) || fallback)
  );
}

export function asList(payload, keys = []) {
  if (Array.isArray(payload)) return payload;
  if (!payload || typeof payload !== "object") return [];
  const candidates = [
    ...keys,
    "items",
    "data",
    "results",
    "industries",
    "ontologies",
    "domains",
    "versions",
  ];
  for (const key of candidates) {
    if (Array.isArray(payload[key])) return payload[key];
  }
  return [];
}

/**
 * Label comes from configured and applicable together.
 * configured false + applicable false is Decide Later and stays editable.
 */
export function getTriState(item) {
  if (!item) return "skip";
  const configured = item.configured === true;
  const applicable = item.applicable === true;
  if (!configured && applicable) return "inconsistent";
  if (!configured) return "skip";
  return applicable ? "applicable" : "not_applicable";
}

export function triStateLabel(state) {
  if (state === "applicable") return "Applicable";
  if (state === "not_applicable") return "Not applicable";
  if (state === "inconsistent") return "Inconsistent";
  if (state === "skip") return "Decide Later";
  return "Decide Later";
}

export function savedDecisionLabel(state) {
  if (state === "applicable") return "Applicable — selected, saved";
  if (state === "not_applicable") return "Not applicable — excluded, saved";
  return triStateLabel(state);
}

export async function listIndustries() {
  return pulseRequest("/industries", { method: "GET" });
}

export async function listOntologiesForIndustry(industryId) {
  return pulseRequest(
    `/industries/${encodeURIComponent(industryId)}/ontologies`,
    { method: "GET" }
  );
}

/** Contract: only customer_name + industry_id */
export async function onboardCustomer(body) {
  return pulseRequest("/customers", {
    method: "POST",
    body: JSON.stringify({
      customer_name: body.customer_name,
      industry_id: body.industry_id,
    }),
  });
}

export async function getContextualizationPage(customerId) {
  return pulseRequest(
    `/customers/${encodeURIComponent(customerId)}/ontology/contextualization`,
    { method: "GET" }
  );
}

export async function getDomainContextualization(customerId, domainId) {
  return pulseRequest(
    `/customers/${encodeURIComponent(customerId)}/ontology/contextualization/${encodeURIComponent(domainId)}`,
    { method: "GET" }
  );
}

export async function getOntologyVersions(customerId) {
  return pulseRequest(
    `/customers/${encodeURIComponent(customerId)}/ontology/versions`,
    { method: "GET" }
  );
}

export async function getOntologyVersionDetail(customerId, version) {
  return pulseRequest(
    `/customers/${encodeURIComponent(customerId)}/ontology/versions/${encodeURIComponent(version)}`,
    { method: "GET" }
  );
}

export async function persistDomainContextualization(customerId, domainId, body) {
  return pulseRequest(
    `/customers/${encodeURIComponent(customerId)}/ontology/${encodeURIComponent(domainId)}/contextualize`,
    {
      method: "POST",
      body: JSON.stringify(body),
    }
  );
}

export function newRequestId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `req-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function withQuery(path, params = {}) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value != null && value !== "") qs.set(key, String(value));
  });
  const q = qs.toString();
  return q ? `${path}?${q}` : path;
}

function normalizeCustomers(payload) {
  const list = Array.isArray(payload)
    ? payload
    : payload?.customers || payload?.items || payload?.data || [];
  return list.map((customer) => ({
    ...customer,
    customer_id: customer.customer_id || customer.id,
    customer_name:
      customer.customer_name || customer.name || customer.customer_id || customer.id,
  }));
}

function normalizeProductLine(line) {
  return {
    ...line,
    id: line.id || line.product_line_id,
    name: line.name || line.product_line_name || line.display_name || line.id,
    aliases: line.aliases || [],
  };
}

function normalizeDomains(payload) {
  const raw = Array.isArray(payload)
    ? payload
    : payload?.domains || payload?.items || payload?.data || [];
  const flat =
    raw.length > 0 &&
    raw.every(
      (row) =>
        (row.product_line_id || row.product_line_name) &&
        (row.domain_id || row.domain) &&
        !row.product_lines
    );

  let domains;
  if (flat) {
    const byDomain = new Map();
    raw.forEach((row) => {
      const id = row.domain_id || row.domain;
      if (!byDomain.has(id)) {
        byDomain.set(id, {
          id,
          name: row.domain_name || row.name || id,
          product_lines: [],
        });
      }
      byDomain.get(id).product_lines.push(normalizeProductLine(row));
    });
    domains = Array.from(byDomain.values());
  } else {
    const loose = Array.isArray(payload?.product_lines) ? payload.product_lines : [];
    domains = raw.map((domain) => {
      const id = domain.id || domain.domain_id || domain.name;
      const nested = domain.product_lines || domain.productLines || [];
      const attached = loose.filter((line) => (line.domain_id || line.domain) === id);
      return {
        ...domain,
        id,
        name: domain.name || domain.domain_name || domain.display_name || id,
        product_lines: [...nested, ...attached].map(normalizeProductLine),
      };
    });
  }

  return {
    customer_id: payload?.customer_id,
    customer_name: payload?.customer_name,
    domains,
  };
}

/** Ingestion Studio — configured customers for the New Ingestion dropdown */
export async function listIngestionCustomers() {
  const res = await jobsRequest("/ingestion/customers", { method: "GET" });
  return { customers: normalizeCustomers(res) };
}

/** Domains and product lines for the selected customer */
export async function getIngestionContext(customerId) {
  const res = await jobsRequest(
    withQuery("/domains", { customer_id: customerId }),
    { method: "GET" }
  );
  return normalizeDomains(res);
}

function normalizeReviewPolicies(payload) {
  const list = Array.isArray(payload)
    ? payload
    : payload?.policies ||
      payload?.review_policies ||
      payload?.items ||
      payload?.data ||
      [];
  return list
    .map((item) => {
      if (typeof item === "string") {
        return { value: item, label: item, description: "" };
      }
      const value =
        item.value || item.hitl_mode || item.mode || item.id || item.name || "";
      return {
        value: String(value),
        label: item.label || item.display_name || item.title || item.name || value,
        description: item.description || item.summary || "",
      };
    })
    .filter((item) => item.value);
}

/** Review policies for the New Ingestion form. */
export async function listReviewPolicies() {
  const res = await jobsRequest("/ingestion/review-policies", { method: "GET" });
  return { policies: normalizeReviewPolicies(res) };
}

export async function listIngestionJobs(_customerId, filters = {}) {
  return jobsRequest(
    withQuery("/jobs", { limit: 50, offset: 0, ...filters }),
    { method: "GET" }
  );
}

export async function submitIngestionJob(body) {
  const form = new FormData();
  form.append("domain", body.domain || "");
  form.append("context_tags", body.context_tags ?? "");
  form.append("hitl_mode", body.hitl_mode || "auto_write");
  form.append("document_nature", body.document_nature || "");
  form.append("project_ids", body.project_ids ?? "");
  form.append("product_line_id", body.product_line_id || "");
  form.append("force_rewrite", body.force_rewrite ? "true" : "false");
  form.append("customer_id", body.customer_id || "");
  (body.files || []).forEach((file) => {
    form.append("files", file, file.name);
  });

  const result = await jobsRequest("/jobs/upload", {
    method: "POST",
    body: form,
  });
  if (result && typeof result === "object" && result.job_id == null && result.id != null) {
    return { ...result, job_id: String(result.id) };
  }
  return result;
}

export async function getIngestionJob(jobId) {
  return jobsRequest(`/jobs/${encodeURIComponent(jobId)}`, { method: "GET" });
}

function parseSseBlock(block) {
  let id = "";
  let eventName = "message";
  const dataLines = [];
  block.split(/\r?\n/).forEach((line) => {
    if (!line || line.startsWith(":")) return;
    const splitAt = line.indexOf(":");
    const field = splitAt === -1 ? line : line.slice(0, splitAt);
    const value = splitAt === -1 ? "" : line.slice(splitAt + 1).replace(/^ /, "");
    if (field === "id") id = value;
    else if (field === "event") eventName = value;
    else if (field === "data") dataLines.push(value);
  });
  if (!id && !dataLines.length) return null;
  const raw = dataLines.join("\n");
  let data = raw;
  if (raw) {
    try {
      data = JSON.parse(raw);
    } catch {
      data = raw;
    }
  } else {
    data = null;
  }
  return { id, event: eventName, data };
}

function copyProgress(job, progress = {}) {
  const next = { ...job };
  const fields = [
    "files_done",
    "files_total",
    "neo4j_nodes",
    "progress_pct",
    "entities_found",
    "weaviate_chunks",
    "blocks_extracted",
    "relationships_found",
    "warning_count",
  ];
  fields.forEach((key) => {
    if (progress[key] != null) next[key] = progress[key];
  });
  return next;
}

export function applyIngestionJobEvent(job, event) {
  if (!job) return job;
  const data = event?.data;
  if (!data || typeof data !== "object") return job;
  const sseName = event?.event;
  const eventType =
    (sseName && sseName !== "message" ? sseName : null) ||
    data.event_type ||
    sseName ||
    "";
  const payload = data.payload_json && typeof data.payload_json === "object" ? data.payload_json : {};
  const progress = payload.progress || data.progress_json || data.progress || {};

  if (
    eventType === "job.status_changed" ||
    eventType === "job.progress" ||
    (!data.stage_id && !Array.isArray(data.stages))
  ) {
    const next = copyProgress(job, progress);
    if (data.status) next.status = data.status;
    if (data.run_id) next.run_id = data.run_id;
    if (data.job_id) next.job_id = data.job_id;
    if (payload.phase || data.phase) next.phase = payload.phase || data.phase;
    if (payload.pending_review_count != null) {
      next.pending_review_count = payload.pending_review_count;
    }
    if (data.pending_review_count != null) {
      next.pending_review_count = data.pending_review_count;
    }
    if (payload.hitl_summary) next.hitl_summary = payload.hitl_summary;
    if (
      data.status === "COMPLETED" ||
      data.status === "COMPLETED_WITH_REVIEW_PENDING"
    ) {
      next.progress_pct = next.progress_pct ?? 100;
    }
    return next;
  }

  if (data.stage_id) {
    const stages = (job.stages || []).map((stage) => {
      if (stage.stage_id === data.stage_id) {
        return {
          ...stage,
          status: data.status || stage.status,
          progress_json: { ...(stage.progress_json || {}), ...progress },
          skip_reason: payload.skip_reason ?? stage.skip_reason ?? null,
          checkpoint_id: payload.checkpoint_id || stage.checkpoint_id,
        };
      }
      if (data.status === "RUNNING" && stage.status === "RUNNING") {
        return { ...stage, status: "SUCCEEDED" };
      }
      return stage;
    });
    if (!stages.some((stage) => stage.stage_id === data.stage_id)) {
      stages.push({
        stage_id: data.stage_id,
        status: data.status,
        progress_json: progress,
        skip_reason: payload.skip_reason || null,
        checkpoint_id: payload.checkpoint_id || null,
      });
    }
    const next = copyProgress({ ...job, stages }, progress);
    if (data.status === "RUNNING") next.current_stage_id = data.stage_id;
    return next;
  }

  if (Array.isArray(data.stages)) {
    return { ...job, ...data, stages: data.stages };
  }
  return job;
}

/**
 * Live job updates from GET /knowledge/v2/jobs/{id}/events.
 * Sends Last-Event-ID once an event id has been seen.
 */
export async function streamIngestionJobEvents(jobId, { lastEventId, signal, onEvent } = {}) {
  const headers = {
    ...getHeaders(false),
    Accept: "text/event-stream",
  };
  if (lastEventId != null && lastEventId !== "") {
    headers["Last-Event-ID"] = String(lastEventId);
  }
  const response = await fetch(
    `${PULSE_URL}${JOBS_PREFIX}/jobs/${encodeURIComponent(jobId)}/events`,
    { method: "GET", headers, signal }
  );
  if (!response.ok) {
    const text = await response.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = text;
    }
    const detail = data && typeof data === "object" ? data.detail : null;
    const message =
      (detail && typeof detail === "object" && (detail.message || detail.code)) ||
      (typeof detail === "string" ? detail : null) ||
      (data && typeof data === "object" && data.message) ||
      `HTTP ${response.status}`;
    const err = new Error(typeof message === "string" ? message : JSON.stringify(message));
    err.status = response.status;
    throw err;
  }

  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    const body = await response.json();
    const events = Array.isArray(body) ? body : body?.events || body?.items || [body];
    events.filter(Boolean).forEach((item, index) => {
      onEvent?.({
        id: String(item.event_id ?? item.id ?? index + 1),
        event: item.event_type || item.event || "message",
        data: item.data || item,
      });
    });
    return;
  }

  const reader = response.body?.getReader();
  if (!reader) return;
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const blocks = buffer.split(/\r?\n\r?\n/);
    buffer = blocks.pop() || "";
    blocks.forEach((block) => {
      const parsed = parseSseBlock(block);
      if (parsed) onEvent?.(parsed);
    });
  }
}

export async function cancelIngestionJob(jobId) {
  return jobsRequest(`/jobs/${encodeURIComponent(jobId)}/cancel`, {
    method: "POST",
    body: "",
    headers: {
      Accept: "*/*",
      "Content-Type": "application/x-www-form-urlencoded",
    },
  });
}

export async function resumeIngestionJob(jobId, reason) {
  return jobsRequest(`/jobs/${encodeURIComponent(jobId)}/resume`, {
    method: "POST",
    headers: {
      Accept: "*/*",
      "Content-Type": "application/json",
      "Idempotency-Key": newRequestId(),
    },
    body: JSON.stringify({ reason: reason || "" }),
  });
}

export async function listHitlReviews(scope, filters = {}) {
  return jobsRequest(
    withQuery("/reviews", {
      ingestion_batch_id: scope.ingestion_batch_id,
      domain_id: scope.domain_id,
      product_line_id: scope.product_line_id,
      limit: 50,
      offset: 0,
      ...filters,
    }),
    { method: "GET" }
  );
}

export async function getHitlReview(reviewId, scope) {
  return jobsRequest(
    withQuery(`/reviews/${encodeURIComponent(reviewId)}`, {
      ingestion_batch_id: scope.ingestion_batch_id,
      domain_id: scope.domain_id,
      product_line_id: scope.product_line_id,
    }),
    { method: "GET" }
  );
}

export async function getHitlReviewHistory(reviewId, scope) {
  return jobsRequest(
    withQuery(`/reviews/${encodeURIComponent(reviewId)}/history`, {
      ingestion_batch_id: scope.ingestion_batch_id,
      domain_id: scope.domain_id,
      product_line_id: scope.product_line_id,
    }),
    { method: "GET" }
  );
}

export async function recordHitlDecision(reviewId, scope, body) {
  const payload = {
    action: body.action,
    notes: body.notes || "",
  };
  if (body.selected_entity_id) {
    payload.selected_entity_id = body.selected_entity_id;
  }
  return jobsRequest(
    withQuery(`/reviews/${encodeURIComponent(reviewId)}/decision`, {
      ingestion_batch_id: scope.ingestion_batch_id,
      domain_id: scope.domain_id,
      product_line_id: scope.product_line_id,
    }),
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
}

/**
 * Bulk HITL decisions. Uses parallel single-decision calls until a dedicated
 * bulk endpoint is available. Returns per-item success/failure.
 * @param {{ ingestion_batch_id: string, domain_id?: string, product_line_id?: string }} scope
 * @param {{ review_id: string, action: string, notes?: string, selected_entity_id?: string }[]} decisions
 */
export async function recordHitlDecisionsBulk(scope, decisions) {
  const rows = Array.isArray(decisions) ? decisions.filter((d) => d?.review_id) : [];
  if (!rows.length) {
    return { total: 0, succeeded: [], failed: [] };
  }
  const settled = await Promise.allSettled(
    rows.map((decision) =>
      recordHitlDecision(decision.review_id, scope, {
        action: decision.action,
        notes: decision.notes || "",
        selected_entity_id: decision.selected_entity_id || "",
      }).then((res) => ({
        review_id: decision.review_id,
        action: decision.action,
        ...res,
      }))
    )
  );
  const succeeded = [];
  const failed = [];
  settled.forEach((result, index) => {
    if (result.status === "fulfilled") {
      succeeded.push(result.value);
      return;
    }
    const err = result.reason;
    failed.push({
      review_id: rows[index].review_id,
      action: rows[index].action,
      message: err?.data?.message || err?.message || "Decision failed",
    });
  });
  return { total: rows.length, succeeded, failed };
}

export async function retryHitlWrite(reviewId, scope) {
  return jobsRequest(
    withQuery(`/reviews/${encodeURIComponent(reviewId)}/execute`, {
      ingestion_batch_id: scope.ingestion_batch_id,
      domain_id: scope.domain_id,
      product_line_id: scope.product_line_id,
    }),
    { method: "POST" }
  );
}

function filenameFromDisposition(header, fallback) {
  if (!header) return fallback;
  const utfMatch = header.match(/filename\*=UTF-8''([^;]+)/i);
  if (utfMatch?.[1]) {
    try {
      return decodeURIComponent(utfMatch[1].trim().replace(/^"|"$/g, ""));
    } catch {
      return utfMatch[1].trim().replace(/^"|"$/g, "");
    }
  }
  const match = header.match(/filename="?([^"]+)"?/i);
  return match?.[1]?.trim() || fallback;
}

export async function downloadIngestionReport(jobId) {
  const headers = { ...getHeaders(false), Accept: "*/*" };
  const response = await fetch(
    `${PULSE_URL}${JOBS_PREFIX}/reports/get-report/${encodeURIComponent(jobId)}`,
    { method: "GET", headers }
  );

  if (!response.ok) {
    const text = await response.text();
    let message = `HTTP ${response.status}`;
    if (text) {
      try {
        const data = JSON.parse(text);
        message =
          data?.message ||
          data?.detail?.message ||
          (typeof data?.detail === "string" ? data.detail : null) ||
          message;
      } catch {
        message = text;
      }
    }
    throw new Error(message);
  }

  const blob = await response.blob();
  const fileName = filenameFromDisposition(
    response.headers.get("Content-Disposition"),
    String(jobId)
  );
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}

export const FF_SESSION_KEYS = {
  customerId: "ff_customer_id",
  customerName: "ff_customer_name",
  industryName: "ff_industry_name",
  customer: "ff_customer",
};

/** Persist the POST /customers response for later Fabric Foundry steps. */
export function saveFabricCustomer(customer) {
  if (!customer?.customer_id) return;
  sessionStorage.setItem(FF_SESSION_KEYS.customerId, String(customer.customer_id));
  sessionStorage.setItem(
    FF_SESSION_KEYS.customerName,
    customer.customer_name || ""
  );
  sessionStorage.setItem(
    FF_SESSION_KEYS.industryName,
    customer.industry_name || ""
  );
  sessionStorage.setItem(FF_SESSION_KEYS.customer, JSON.stringify(customer));
}

export function readFabricCustomer() {
  try {
    const raw = sessionStorage.getItem(FF_SESSION_KEYS.customer);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function clearFabricCustomer() {
  sessionStorage.removeItem(FF_SESSION_KEYS.customerId);
  sessionStorage.removeItem(FF_SESSION_KEYS.customerName);
  sessionStorage.removeItem(FF_SESSION_KEYS.industryName);
  sessionStorage.removeItem(FF_SESSION_KEYS.customer);
}

export const FF_EVENTS = {
  setTab: "ff:setTab",
  customerChanged: "ff:customerChanged",
};
