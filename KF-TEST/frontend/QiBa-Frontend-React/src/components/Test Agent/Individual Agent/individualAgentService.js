const BASE_URL = import.meta.env.VITE_AGENT_STREAM_API_URL;

import { fetchEventSource } from "@microsoft/fetch-event-source";

import getUserDataFromLocalStorage from "../../LocalStorage/localStorageService";

const getHeaders = () => {
    const { authToken } = getUserDataFromLocalStorage();

    return {
        Authorization: `Bearer ${authToken}`,
    };
};

export const getWorkflowRuns = async () => {
  try {
    const { authToken} = getUserDataFromLocalStorage();

    const response = await fetch(
      `${BASE_URL}/agents/test-case/runs`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${authToken}`,
          "Content-Type": "application/json",
        },
      }
    );

    if (!response.ok) {
      throw new Error("Failed to fetch workflow runs");
    }

    const data = await response.json();

    return data || [];
  } catch (error) {
    console.error(
      "Error fetching workflow runs, loading mock data:",
      error
    );
  }
};

export const getDashboardSummary = async () => {
  try {
    const { authToken} = getUserDataFromLocalStorage();

    const response = await fetch(
      `${BASE_URL}/agents/test-case/dashboard/summary`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${authToken}`,
          "Content-Type": "application/json",
        },
      }
    );

    if (!response.ok) {
      throw new Error("Failed to fetch dashboard summary");
    }

    const data = await response.json();

    return data;
  } catch (error) {
    console.error(
      "Error fetching dashboard summary:",
      error
    );

    return {
      total_runs: 0,
      success_rate: 0,
      avg_processing_time_minutes: 0,
      test_cases_generated: 0,
    };
  }
};

export const generateTestCases = async ({
    storyId,
    storyText = "",
    documents = [],
    screenshots = [],
    figmaUrl = "",
}) => {
    try {
        const formData = new FormData();

        formData.append("story_id", storyId || "");
        formData.append("story_text", storyText || "");
        formData.append("figma_url", figmaUrl || "");

        documents.forEach((file) => {
            formData.append("documents", file);
        });

        screenshots.forEach((item) => {
            formData.append(
                "images",
                item.file || item
            );
        });

        const response = await fetch(
            `${BASE_URL}/agents/test-case/generate`,
            {
                method: "POST",
                headers: {
                    Authorization: getHeaders().Authorization,
                },
                body: formData,
            }
        );

        if (!response.ok) {
            throw new Error(
                "Failed to generate test cases"
            );
        }

        return await response.json();
    } catch (error) {
        console.error(
            "Generate Test Cases Error:",
            error
        );
        throw error;
    }
};

export const createTestCaseStream = (
    streamUrl,
    {
        onProgress,
        onComplete,
        onError,
    }
) => {
    const { authToken } =
        getUserDataFromLocalStorage();

    const controller =
        new AbortController();

    fetchEventSource(
        `${BASE_URL}${streamUrl}`,
        {
            method: "GET",

            headers: {
                Authorization: `Bearer ${authToken}`,
                Accept: "text/event-stream",
            },

            signal: controller.signal,

            async onopen(response) {
                if (!response.ok) {
                    throw new Error(
                        `Stream connection failed: ${response.status}`
                    );
                }
            },

            onmessage(event) {
                try {
                    const data = JSON.parse(
                        event.data
                    );

                    if (
                        event.event === "progress"
                    ) {
                        onProgress?.(data);
                    }

                    if (
                        event.event === "response"
                    ) {
                        const finalResponse =
                            JSON.parse(
                                data.message
                            );

                        onComplete?.(
                            finalResponse
                        );

                        controller.abort();
                    }
                } catch (error) {
                    console.error(
                        "Stream parse error:",
                        error
                    );
                }
            },

            onerror(error) {
                console.error(
                    "Stream error:",
                    error
                );

                onError?.(error);

                controller.abort();

                throw error;
            },

            openWhenHidden: true,
        }
    ).catch((error) => {
        if (
            error.name !== "AbortError"
        ) {
            onError?.(error);
        }
    });

    return controller;
};

export const downloadGeneratedFile = async (
    downloadUrl
) => {
    try {
        const response = await fetch(
            `${BASE_URL}${downloadUrl}`,
            {
                method: "GET",
                headers: getHeaders(),
            }
        );

        if (!response.ok) {
            throw new Error(
                "Failed to download file"
            );
        }

        return await response.blob();
    } catch (error) {
        console.error(
            "Download Error:",
            error
        );
        throw error;
    }
};

export const pushFileToJira = async (
    jiraId,
    fileBlob,
    fileName
) => {
    try {
        const formData = new FormData();

        formData.append(
            "file",
            fileBlob,
            fileName
        );

        const response = await fetch(
            `${BASE_URL}/jira/${jiraId}/attachments`,
            {
                method: "POST",
                headers: getHeaders(),
                body: formData,
            }
        );

        if (!response.ok) {
            throw new Error(
                "Failed to push file to Jira"
            );
        }

        return await response.json();
    } catch (error) {
        console.error(
            "Push To Jira Error:",
            error
        );
        throw error;
    }
};

export const getWorkflowRunDetails = async (workflowId) => {
    try {
        const { authToken } = getUserDataFromLocalStorage();

        const response = await fetch(
            `${BASE_URL}/agents/test-case/runs/${workflowId}`,
            {
                method: "GET",
                headers: {
                    Authorization: `Bearer ${authToken}`,
                    "Content-Type": "application/json",
                },
            }
        );

        if (!response.ok) {
            throw new Error(
                "Failed to fetch workflow details"
            );
        }

        return await response.json();
    } catch (error) {
        console.error(
            "Error fetching workflow details:",
            error
        );
        throw error;
    }
};