import getUserDataFromLocalStorage from "../LocalStorage/localStorageService";

const BASE_URL = import.meta.env.VITE_STREAM_V2_API_BASE_URL;
const PULSE_BASE_URL = import.meta.env.VITE_PULSE;

const getAuthHeaders = () => ({
  accept: "application/json",
  Authorization: `Bearer ${getUserDataFromLocalStorage().authToken}`,
});

function actionErrorMessage(data, fallback) {
  if (typeof data === "string" && data.trim()) return data;
  if (data && typeof data === "object") {
    return data.message || data.error || data.detail || data.details || data.title || fallback;
  }
  return fallback;
}

async function parseResponse(response) {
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
    throw new Error(actionErrorMessage(data, `Error: ${response.status}`));
  }
  return data;
}

export const getUsers = async () => {
  // TIA demo change: path moved so upload vs previous upload has a contract impact
  const response = await fetch(`${BASE_URL}/workspace/members/v2`, {
    method: "GET",
    headers: getAuthHeaders(),
  });

  if (!response.ok) {
    throw new Error(`Error: ${response.status}`);
  }

  return response.json();
};

export const getUserById = async (userId) => {
  const response = await fetch(
    `${BASE_URL}/workspace/members/${encodeURIComponent(userId)}`,
    {
      method: "GET",
      headers: getAuthHeaders(),
    },
  );

  return parseResponse(response);
};

export const getProjects = async (customerId) => {
  if (customerId == null || customerId === "") {
    throw new Error("customerId is required");
  }

  const query = new URLSearchParams({
    customerId: String(customerId),
  });

  const response = await fetch(
    `${BASE_URL}/directory/projects?${query.toString()}`,
    {
      method: "GET",
      headers: getAuthHeaders(),
    },
  );

  return parseResponse(response);
};

export const getRoles = async () => {
  const response = await fetch(`${BASE_URL}/access/roles`, {
    method: "GET",
    headers: {
      ...getAuthHeaders(),
      accept: "application/json",
    },
  });

  return parseResponse(response);
};


export const getRoleTitles = async () => {
  const response = await fetch(
    `${BASE_URL}/platform/reference-data?key=Persona`,
    {
      method: "GET",
      headers: getAuthHeaders(),
    },
  );

  return parseResponse(response);
};

export const getDomains = async (customerId) => {
  // const tempID = "Pulse AI_Commerce Bank_518436b2-caf7-4626-96cc-a5ec94cfd107"
  if (customerId == null || customerId === "") {
    throw new Error("customerId is required");
  }

  const response = await fetch(
    `${BASE_URL}/knowledge/foundry/customers/${encodeURIComponent(customerId)}/ontology/contextualization`,
    {
      method: "GET",
      headers: {
        ...getAuthHeaders(),
        accept: "*/*",
      },
    },
  );

  return parseResponse(response);
};

export const getProductLines = async (customerId, domainId) => {
  if (customerId == null || customerId === "") {
    throw new Error("customerId is required");
  }
  if (domainId == null || domainId === "") {
    throw new Error("domainId is required");
  }
  // const tempID = "Pulse AI_Commerce Bank_518436b2-caf7-4626-96cc-a5ec94cfd107"
  const response = await fetch(
    `${BASE_URL}/knowledge/foundry/customers/${encodeURIComponent(customerId)}/ontology/contextualization/${encodeURIComponent(domainId)}`,
    {
      method: "GET",
      headers: {
        ...getAuthHeaders(),
        accept: "*/*",
      },
    },
  );

  return parseResponse(response);
};

export const manageUser = async (payload) => {
  const response = await fetch(`${BASE_URL}/workspace/members/manage`, {
    method: "POST",
    headers: {
      ...getAuthHeaders(),
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  return parseResponse(response);
};

export const createUser = manageUser;
export const updateUser = manageUser;

export const updateUserStatus = async (userId, status) => {
  const response = await fetch(
    `${BASE_URL}/workspace/members/status/${encodeURIComponent(userId)}`,
    {
      method: "POST",
      headers: {
        ...getAuthHeaders(),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ status }),
    },
  );

  return parseResponse(response);
};
