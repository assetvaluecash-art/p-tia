import getUserDataFromLocalStorage from "../../LocalStorage/localStorageService";
import { showAlert } from "../../../common/AlertMessage";

export const BASE_URL = import.meta.env.VITE_AGENT_STREAM_API_URL;
export const wsBase = import.meta.env.VITE_STREAM_V2_WS_BASE_URL_DEEP_AGENT;
// export const CLI_TEMP_BASE = `${import.meta.env.VITE_TEMP_URL}`;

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

const getFilenameFromDisposition = (header, fallback) => {
    if (!header) return fallback;
    const match = /filename\*?=(?:UTF-8''|")?([^\";]+)"?/i.exec(header);
    if (!match?.[1]) return fallback;
    try {
        return decodeURIComponent(match[1].trim());
    } catch {
        return match[1].trim();
    }
};

const triggerBlobDownload = (blob, fileName) => {
    const objectUrl = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = objectUrl;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(objectUrl);
};

const notifyDownloadError = (error, fallback) => {
    showAlert(error?.message || fallback);
};

export const getCliRunsMetrics = async () => {
    try {
        const response = await fetch(
            `${BASE_URL}/agents/v2/runs/metrics`,
            {
                method: "GET",
                headers: getAuthHeaders(),
            }
        );

        if (!response.ok) {
            const errorMsg = await getErrorMessage(
                response,
                `Failed to load metrics: ${response.status}`
            );
            throw new Error(errorMsg);
        }

        const data = await response.json();
        return data?.metrics || data?.data || data || [];
    } catch (error) {
        console.error("API Error:", error);
        throw error;
    }
};

export const getCliRunsTable = async () => {
    try {
        const response = await fetch(
            `${BASE_URL}/agents/v2/runs/table`,
            {
                method: "GET",
                headers: getAuthHeaders(),
            }
        );

        if (!response.ok) {
            const errorMsg = await getErrorMessage(
                response,
                `Failed to load runs table: ${response.status}`
            );
            throw new Error(errorMsg);
        }

        const data = await response.json();
        if (data?.columnOrder || data?.columnDetails || data?.column_order) {
            return data;
        }
        if (
            data?.data &&
            (data.data.columnOrder ||
                data.data.columnDetails ||
                data.data.column_order)
        ) {
            return data.data;
        }
        return data || {};
    } catch (error) {
        console.error("API Error:", error);
        throw error;
    }
};

export const getCliRunEvents = async (runId) => {
    try {
        const response = await fetch(
            `${BASE_URL}/agents/v2/runs/${runId}/events`,
            {
                method: "GET",
                headers: getAuthHeaders(),
            }
        );

        if (!response.ok) {
            const errorMsg = await getErrorMessage(
                response,
                `Failed to load run events: ${response.status}`
            );
            throw new Error(errorMsg);
        }

        const data = await response.json();
        return data?.data || data || {};
    } catch (error) {
        console.error("API Error:", error);
        throw error;
    }
};

export const openCliDownloadUrl = async (url, fileName) => {
    if (!url) return;

    try {
        const absoluteUrl = /^https?:\/\//i.test(url)
            ? url
            : `${BASE_URL}${url.startsWith("/") ? url : `/${url}`}`;

        const response = await fetch(absoluteUrl, {
            method: "GET",
            headers: {
                Authorization: `Bearer ${getUserDataFromLocalStorage().authToken}`,
            },
        });

        if (!response.ok) {
            const errorMsg = await getErrorMessage(
                response,
                `Failed to download: ${response.status}`
            );
            throw new Error(errorMsg);
        }

        const blob = await response.blob();
        const fallbackName =
            fileName ||
            String(url).split("/").filter(Boolean).pop()?.split("?")[0] ||
            "download";
        const resolvedName = getFilenameFromDisposition(
            response.headers.get("content-disposition"),
            fallbackName
        );
        triggerBlobDownload(blob, resolvedName);
        return { fileName: resolvedName, blob };
    } catch (error) {
        console.error("API Error:", error);
        notifyDownloadError(error, "Failed to download file");
        throw error;
    }
};

export const getCliFetchOptions = () => ({
    headers: {
        Authorization: `Bearer ${getUserDataFromLocalStorage().authToken}`,
    },
});

export const uploadCliIngestFile = async (file, config = {}) => {
    try {
        const formData = new FormData();
        formData.append("file", file);
        formData.append(
            "config_json",
            JSON.stringify({
                source_type: config.source_type
            })
        );

        const response = await fetch(`${BASE_URL}/agents/v2/upload`, {
            method: "POST",
            headers: {
                Authorization: `Bearer ${getUserDataFromLocalStorage().authToken}`,
            },
            body: formData,
        });

        if (!response.ok) {
            const errorMsg = await getErrorMessage(
                response,
                `Failed to upload file: ${response.status}`
            );
            throw new Error(errorMsg);
        }

        const data = await response.json();
        return data?.data || data || {};
    } catch (error) {
        console.error("API Error:", error);
        throw error;
    }
};

export const invokeCliAdoQuery = async (adoQueryUrl) => {
    try {
        const response = await fetch(`${BASE_URL}/agents/v2/start`, {
            method: "POST",
            headers: {
                ...getAuthHeaders(),
                "Content-Type": "application/json",
            },
            body: JSON.stringify({
                source_type: "ado",
                ado_query_url: adoQueryUrl,
            }),
        });

        if (!response.ok) {
            const errorMsg = await getErrorMessage(
                response,
                `Failed to start Azure DevOps analysis: ${response.status}`
            );
            throw new Error(errorMsg);
        }

        const data = await response.json();
        return data?.data || data || {};
    } catch (error) {
        console.error("API Error:", error);
        throw error;
    }
};

export const getCliRunStatus = async (runId) => {
    try {
        const response = await fetch(`${BASE_URL}/agents/v2/${runId}/status`, {
            method: "GET",
            headers: getAuthHeaders(),
        });

        if (!response.ok) {
            const errorMsg = await getErrorMessage(
                response,
                `Failed to load run status: ${response.status}`
            );
            throw new Error(errorMsg);
        }

        const data = await response.json();
        return data?.data || data || {};
    } catch (error) {
        console.error("API Error:", error);
        throw error;
    }
};

export const getCliAnalysisTraces = async (runId, { limit = 300 } = {}) => {
    try {
        const params = new URLSearchParams();
        if (limit != null) params.set("limit", String(limit));
        const query = params.toString();
        const response = await fetch(
            `${BASE_URL}/agents/v2/${runId}/analysis-traces${query ? `?${query}` : ""}`,
            {
                method: "GET",
                headers: getAuthHeaders(),
            }
        );

        if (!response.ok) {
            const errorMsg = await getErrorMessage(
                response,
                `Failed to load analysis traces: ${response.status}`
            );
            throw new Error(errorMsg);
        }

        const data = await response.json();
        return data?.data || data || {};
    } catch (error) {
        console.error("API Error:", error);
        throw error;
    }
};

export const getCliReviewCurrent = async (runId) => {
    try {
        const response = await fetch(
            `${BASE_URL}/agents/v2/${runId}/review/current`,
            {
                method: "GET",
                headers: getAuthHeaders(),
            }
        );

        if (!response.ok) {
            const errorMsg = await getErrorMessage(
                response,
                `Failed to load review: ${response.status}`
            );
            throw new Error(errorMsg);
        }

        const data = await response.json();
        return data?.data || data || {};
    } catch (error) {
        console.error("API Error:", error);
        throw error;
    }
};

export const postCliReviewDecision = async (runId, stage, body = {}) => {
    try {
        const response = await fetch(
            `${BASE_URL}/agents/v2/${runId}/review/${stage}/decision`,
            {
                method: "POST",
                headers: {
                    ...getAuthHeaders(),
                    "Content-Type": "application/json",
                },
                body: JSON.stringify(body),
            }
        );

        if (!response.ok) {
            const errorMsg = await getErrorMessage(
                response,
                `Failed to submit review decision: ${response.status}`
            );
            throw new Error(errorMsg);
        }

        const data = await response.json();
        return data?.data || data || {};
    } catch (error) {
        console.error("API Error:", error);
        throw error;
    }
};

export const streamCliRun = async (
    runId,
    { onProgress, onComplete, onError, signal } = {}
) => {
    try {
        const response = await fetch(
            `${BASE_URL}/agents/v2/${runId}/stream`,
            {
                method: "GET",
                headers: {
                    Authorization: `Bearer ${getUserDataFromLocalStorage().authToken}`,
                    Accept: "text/event-stream",
                },
                signal,
            }
        );

        if (!response.ok) {
            const errorMsg = await getErrorMessage(
                response,
                `Failed to start stream: ${response.status}`
            );
            throw new Error(errorMsg);
        }

        if (!response.body) {
            throw new Error("No stream available");
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder("utf-8");
        let buffer = "";

        while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            buffer += decoder.decode(value, { stream: true });
            const events = buffer.split(/\r?\n\r?\n/);

            for (let i = 0; i < events.length - 1; i++) {
                const rawEvent = events[i].trim();
                if (!rawEvent || rawEvent.startsWith(":")) continue;

                const lines = rawEvent.split(/\r?\n/);
                const eventLine = lines.find((l) => l.startsWith("event:"));
                const eventType =
                    eventLine?.replace(/^event:\s?/, "").trim() || "message";
                const dataLines = lines.filter((l) => l.startsWith("data:"));
                if (!dataLines.length) continue;

                const rawData = dataLines
                    .map((line) => line.replace(/^data:\s?/, "").trim())
                    .join("");

                if (!rawData || rawData === "[DONE]") continue;

                let data;
                try {
                    data = JSON.parse(rawData);
                } catch {
                    data = rawData;
                }

                if (eventType === "response") {
                    let payload = data;
                    if (typeof data?.message === "string") {
                        try {
                            payload = {
                                ...data,
                                parsedMessage: JSON.parse(data.message),
                            };
                        } catch {
                            payload = data;
                        }
                    }
                    onComplete?.(payload);
                } else if (eventType === "progress") {
                    onProgress?.(data);
                } else {
                    onProgress?.(data);
                }
            }

            buffer = events[events.length - 1];
        }
    } catch (error) {
        console.error("API Error:", error);
        onError?.(error);
        throw error;
    }
};

const REPORT_FILE_NAMES = {
    word: "Executive_Report.docx",
    master: "Master_Data.xlsx",
    defects: "Defects.xlsx",
    rca: "RCA_Summary.xlsx",
};

export const getCliReportFileName = (reportType, runId) =>
    REPORT_FILE_NAMES[reportType] || `${reportType}-${runId}`;

export const getCliReportDownloadPath = (runId, reportType) =>
    `/agents/v2/${runId}/report/${reportType}`;

export const getCliReportList = async (runId) => {
    try {
        const response = await fetch(
            `${BASE_URL}/agents/v2/${runId}/reports`,
            {
                method: "GET",
                headers: getAuthHeaders(),
            }
        );

        if (!response.ok) {
            const errorMsg = await getErrorMessage(
                response,
                `Failed to load reports: ${response.status}`
            );
            throw new Error(errorMsg);
        }

        const data = await response.json();
        return data?.data || data || {};
    } catch (error) {
        console.error("API Error:", error);
        throw error;
    }
};

export const downloadCliReport = async (runId, reportType) => {

    try {
        const response = await fetch(
            `${BASE_URL}/agents/v2/${runId}/report/${reportType}`,
            {
                method: "GET",
                headers: {
                    Authorization: `Bearer ${getUserDataFromLocalStorage().authToken}`,
                },
            }
        );

        if (!response.ok) {
            const errorMsg = await getErrorMessage(
                response,
                `Failed to download ${reportType}: ${response.status}`
            );
            throw new Error(errorMsg);
        }

        const blob = await response.blob();
        const fileName = getFilenameFromDisposition(
            response.headers.get("content-disposition"),
            REPORT_FILE_NAMES[reportType] || `${reportType}-${runId}`
        );
        triggerBlobDownload(blob, fileName);
        return { fileName, blob };
    } catch (error) {
        console.error("API Error:", error);
        notifyDownloadError(error, `Failed to download ${reportType}`);
        throw error;
    }
};

export const downloadAllCliReports = async (
    runId,
    reportTypes = ["word", "master", "defects", "rca"]
) => {
    try {
        const JSZip = (await import("jszip")).default;
        const zip = new JSZip();

        for (const reportType of reportTypes) {
            const response = await fetch(
                `${BASE_URL}/agents/v2/${runId}/report/${reportType}`,
                {
                    method: "GET",
                    headers: {
                        Authorization: `Bearer ${getUserDataFromLocalStorage().authToken}`,
                    },
                }
            );

            if (!response.ok) {
                const errorMsg = await getErrorMessage(
                    response,
                    `Failed to download ${reportType}: ${response.status}`
                );
                throw new Error(errorMsg);
            }

            const blob = await response.blob();
            const fileName = getFilenameFromDisposition(
                response.headers.get("content-disposition"),
                REPORT_FILE_NAMES[reportType] || `${reportType}-${runId}`
            );
            zip.file(fileName, blob);
        }

        const zipBlob = await zip.generateAsync({ type: "blob" });
        triggerBlobDownload(zipBlob, `Reports_${runId}.zip`);
        return true;
    } catch (error) {
        console.error("API Error:", error);
        notifyDownloadError(error, "Failed to download all reports");
        throw error;
    }
};

/** Build ws(s):// URL for post-run chat. Use wss when API is HTTPS. */
export const getCliChatWsUrl = (runId) => {

    return `${wsBase}/agents/v2/session/${runId}/chat`;
};

/**
 * Dedicated WebSocket session for a single DLA run chat.
 * Auth is sent in the first JSON message (authorization + content).
 */
export const createCliRunChatSession = (
    runId,
    { onMessage, onError, onOpen, onClose } = {}
) => {
    let socket = null;

    const connect = () =>
        new Promise((resolve, reject) => {
            if (!runId) {
                reject(new Error("Run ID is required for chat"));
                return;
            }

            if (socket) {
                try {
                    socket.close();
                } catch {
                    /* ignore */
                }
                socket = null;
            }

            let settled = false;
            socket = new WebSocket(getCliChatWsUrl(runId));

            socket.onopen = () => {
                settled = true;
                onOpen?.();
                resolve();
            };

            socket.onmessage = (event) => {
                try {
                    const data =
                        typeof event.data === "string"
                            ? JSON.parse(event.data)
                            : event.data;
                    onMessage?.(data);
                } catch (error) {
                    onError?.(error);
                }
            };

            socket.onerror = (error) => {
                onError?.(error);
                if (!settled) {
                    settled = true;
                    reject(new Error("Chat WebSocket connection failed"));
                }
            };

            socket.onclose = () => {
                onClose?.();
                socket = null;
            };
        });

    const send = (content) => {
        if (!socket || socket.readyState !== WebSocket.OPEN) {
            throw new Error("Chat is not connected");
        }
        const token = getUserDataFromLocalStorage()?.authToken;
        socket.send(
            JSON.stringify({
                authorization: `Bearer ${token}`,
                content,
            })
        );
    };

    const close = () => {
        if (!socket) return;
        try {
            socket.close();
        } catch {
            /* ignore */
        }
        socket = null;
    };

    return {
        connect,
        send,
        close,
        isOpen: () => socket?.readyState === WebSocket.OPEN,
    };
};

const fetchCliChatTraces = async (runId, kind, { messageId } = {}) => {
    const params = new URLSearchParams();
    if (messageId) params.set("message_id", messageId);

    const query = params.toString();
    const response = await fetch(
        `${BASE_URL}/agents/v2/${runId}/chat/${kind}${query ? `?${query}` : ""}`,
        {
            method: "GET",
            headers: getAuthHeaders(),
        }
    );

    if (!response.ok) {
        const errorMsg = await getErrorMessage(
            response,
            `Failed to load chat ${kind}: ${response.status}`
        );
        throw new Error(errorMsg);
    }

    const data = await response.json();
    return data?.data || data || {};
};

export const getCliChatE2eTraces = (runId, options) =>
    fetchCliChatTraces(runId, "traces", options);


/** Load all e2e-traces for a run (single request; dedupe by event_id). */
export const getCliChatE2eTracesAll = async (runId, { messageId } = {}) => {
    if (!runId) return [];

    const data = await getCliChatE2eTraces(runId, { messageId });
    const events = Array.isArray(data?.events)
        ? data.events
        : Array.isArray(data)
            ? data
            : [];

    const seen = new Set();
    const unique = [];
    for (const event of events) {
        const key =
            event?.event_id ||
            `${event?.message_id || ""}:${event?.event_type || ""}:${event?.created_at || ""}:${JSON.stringify(event?.event_data || {})}`;
        if (seen.has(key)) continue;
        seen.add(key);
        unique.push(event);
    }

    return unique;
};