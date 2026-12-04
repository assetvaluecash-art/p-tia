import getUserDataFromLocalStorage from "../../LocalStorage/localStorageService";

export const BASE_URL = import.meta.env.VITE_AGENT_STREAM_API_URL;
export const wsBase = import.meta.env.VITE_STREAM_V2_WS_BASE_URL_DEEP_AGENT;
export const TEMP_BASE_URL = import.meta.env.VITE_PULSE_NATIVE_URL;

const PROJECTS_URL = `${BASE_URL}/automation/projects`;

const getAuthHeaders = () => ({
  Accept: "application/json",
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

const formatProvider = (provider) => {
  if (!provider) return "";
  if (provider === "azure_devops") return "Azure DevOps";
  return String(provider).replace(/_/g, " ");
};

const normalizeProject = (item, index = 0) => {
  if (!item || typeof item !== "object") return null;

  const name =
    item.display_name ??
    item.name ??
    item.title ??
    item.project_name ??
    item.projectName ??
    "";
  const repository =
    item.repo_name ??
    item.repository ??
    item.repo ??
    item.repository_name ??
    item.repositoryName ??
    "";
  const branch = item.branch ?? "";
  const status = item.status ?? "";
  const skillKey = item.skill_key ?? item.skillKey ?? "";

  return {
    id: String(item.project_id ?? item.id ?? item.projectId ?? index),
    name,
    description:
      item.description ??
      item.desc ??
      "",
    adoProject:
      item.adoProject ??
      item.ado_project ??
      item.azureDevOpsProject ??
      formatProvider(item.provider) ??
      "",
    repository,
    repoUrl: item.repo_url ?? item.repoUrl ?? "",
    skillKey,
    branch,
    status,
    provider: item.provider ?? "",
    raw: item,
  };
};

const extractProjectsList = (data) => {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.projects)) return data.projects;
  if (Array.isArray(data?.data)) return data.data;
  if (Array.isArray(data?.data?.projects)) return data.data.projects;
  if (Array.isArray(data?.items)) return data.items;
  if (Array.isArray(data?.results)) return data.results;
  return [];
};

export const getPulseNativeProjects = async () => {
  try {
    const response = await fetch(PROJECTS_URL, {
      method: "GET",
      headers: getAuthHeaders(),
    });

    if (!response.ok) {
      const errorMsg = await getErrorMessage(
        response,
        `Failed to load projects: ${response.status}`
      );
      throw new Error(errorMsg);
    }

    const data = await response.json();
    const list = extractProjectsList(data);

    return list.map(normalizeProject).filter(Boolean);
  } catch (error) {
    console.error("API Error:", error);
    throw error;
  }
};

const EMPTY_WORKFLOW_TABLE = {
  columnDetails: [],
  columnOrder: [],
  data: [],
  total: 0,
};

const asArray = (value) => (Array.isArray(value) ? value : []);

const normalizeWorkflowTable = (payload) => {
  const source =
    payload &&
      typeof payload === "object" &&
      !Array.isArray(payload) &&
      !Array.isArray(payload.columnDetails) &&
      !Array.isArray(payload.columnOrder) &&
      payload.data &&
      typeof payload.data === "object" &&
      !Array.isArray(payload.data)
      ? payload.data
      : payload;

  if (Array.isArray(source)) {
    return { ...EMPTY_WORKFLOW_TABLE, data: source, total: source.length };
  }

  if (!source || typeof source !== "object") {
    return EMPTY_WORKFLOW_TABLE;
  }

  const data = asArray(source.data);
  const total = Number(source.total);

  return {
    columnDetails: asArray(source.columnDetails),
    columnOrder: asArray(source.columnOrder),
    data,
    total: Number.isFinite(total) ? total : data.length,
  };
};

export const getPulseNativeRuns = async (projectId) => {
  if (!projectId) return EMPTY_WORKFLOW_TABLE;

  const params = new URLSearchParams({ project_id: String(projectId) });
  const response = await fetch(
    `${BASE_URL}/automation/workflows?${params.toString()}`,
    {
      method: "GET",
      headers: getAuthHeaders(),
    }
  );

  if (!response.ok) {
    const errorMsg = await getErrorMessage(
      response,
      `Failed to load workflows: ${response.status}`
    );
    throw new Error(errorMsg);
  }

  const data = await response.json();
  return normalizeWorkflowTable(data);
};
