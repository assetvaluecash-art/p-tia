import getUserDataFromLocalStorage from "../../LocalStorage/localStorageService";

export const BASE_URL = import.meta.env.VITE_AGENT_STREAM_API_URL;
// export const BASE_URL = import.meta.env.VITE_TEMP_URL

const getAuthHeaders = () => ({
  accept: "application/json",
  Authorization: `Bearer ${getUserDataFromLocalStorage().authToken}`,
});

const getErrorMessage = async (response, fallback) => {
  try {
    const body = await response.json();
    return (
      body?.message ||
      body?.detail ||
      body?.details ||
      body?.error ||
      fallback
    );
  } catch {
    return fallback;
  }
};

export const getBddFetchOptions = () => ({
  headers: {
    Authorization: `Bearer ${getUserDataFromLocalStorage().authToken}`,
  },
});

const buildBddFormData = ({
  businessTestExcel,
  phaseId = 1,
  swaggerUrl = "",
  swaggerJson = null,
  apiFlowDefinition = null,
} = {}) => {
  if (!businessTestExcel) {
    throw new Error("Business test Excel file is required");
  }

  const formData = new FormData();
  formData.append("business_test_excel", businessTestExcel);
  formData.append("phase_id", String(phaseId));
  formData.append("swagger_url", swaggerUrl || "");

  if (swaggerJson) {
    formData.append("swagger_json", swaggerJson);
  } else {
    formData.append("swagger_json", "");
  }

  if (apiFlowDefinition) {
    formData.append("api_flow_definition", apiFlowDefinition);
  } else {
    formData.append("api_flow_definition", "");
  }

  return formData;
};

const tryParseJson = (raw) => {
  if (!raw || raw === "[DONE]") return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

const emitParsedChunk = (raw, onProgress) => {
  const trimmed = String(raw || "").trim();
  if (!trimmed || trimmed.startsWith(":")) return;

  // SSE block
  if (trimmed.includes("data:") || trimmed.startsWith("event:")) {
    const lines = trimmed.split(/\r?\n/);
    const dataLines = lines.filter((line) => line.startsWith("data:"));
    if (!dataLines.length) return;
    const rawData = dataLines
      .map((line) => line.replace(/^data:\s?/, "").trim())
      .join("");
    const data = tryParseJson(rawData);
    if (data) onProgress?.(data);
    return;
  }

  // NDJSON / single JSON object
  const data = tryParseJson(trimmed);
  if (data) onProgress?.(data);
};

const isTerminalPayload = (payload) => {
  if (!payload || typeof payload !== "object") return false;
  const type = String(payload.type || "").toLowerCase();
  const status = String(payload.status || "").toLowerCase();
  if (
    ["complete", "completed", "done", "result", "final", "error", "failed"].includes(
      type,
    )
  ) {
    return true;
  }
  if (
    ["completed", "complete", "done", "success", "failed", "error"].includes(status)
  ) {
    return true;
  }
  if (payload.error || payload.failed) return true;
  return type === "streaming" ? false : Boolean(payload.result || payload.output);
};


export const streamBddSwaggerApiContract = async (
  {
    businessTestExcel,
    phaseId = 1,
    swaggerUrl = "",
    swaggerJson = null,
    apiFlowDefinition = null,
  } = {},
  { onProgress, onComplete, onError, signal } = {},
) => {
  try {
    const formData = buildBddFormData({
      businessTestExcel,
      phaseId,
      swaggerUrl,
      swaggerJson,
      apiFlowDefinition,
    });

    const response = await fetch(
      `${BASE_URL}/bdd/swagger-contract`,
      {
        method: "POST",
        headers: {
          accept: "text/event-stream, application/json, */*",
          Authorization: `Bearer ${getUserDataFromLocalStorage().authToken}`,
        },
        body: formData,
        signal,
      },
    );

    if (!response.ok) {
      const errorMsg = await getErrorMessage(
        response,
        `Failed to process API specification: ${response.status}`,
      );
      throw new Error(errorMsg);
    }

    if (!response.body) {
      throw new Error("No stream available");
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder("utf-8");
    let buffer = "";
    let lastPayload = null;
    let completed = false;

    const handlePayload = (payload) => {
      lastPayload = payload;
      onProgress?.(payload);
      if (!completed && isTerminalPayload(payload)) {
        completed = true;
        onComplete?.(payload);
      }
    };

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });

      // Prefer SSE event framing; also support NDJSON lines
      const frames =
        buffer.includes("\n\n") || buffer.includes("\r\n\r\n")
          ? buffer.split(/\r?\n\r?\n/)
          : buffer.split(/\r?\n/);

      for (let i = 0; i < frames.length - 1; i++) {
        emitParsedChunk(frames[i], handlePayload);
      }

      buffer = frames[frames.length - 1];
    }

    if (buffer.trim()) {
      emitParsedChunk(buffer, handlePayload);
    }

    if (!completed) {
      onComplete?.(lastPayload || { ok: true });
    }
    return lastPayload || { ok: true };
  } catch (error) {
    if (error?.name === "AbortError") {
      throw error;
    }
    console.error("API Error:", error);
    onError?.(error);
    throw error;
  }
};

/** Non-streaming fallback kept for callers that only need a final JSON body. */
export const postBddSwaggerApiContract = async (params = {}) => {
  return streamBddSwaggerApiContract(params);
};

export { getAuthHeaders, getErrorMessage };
