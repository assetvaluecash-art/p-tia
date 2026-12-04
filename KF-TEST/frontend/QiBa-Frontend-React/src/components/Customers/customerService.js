import getUserDataFromLocalStorage from "../LocalStorage/localStorageService";

const BASE_URL = import.meta.env.VITE_PULSE;
const FABRIC_BASE_URL = import.meta.env.VITE_AGENT_KB_FABRIC_API_URL;

const getAuthHeaders = () => ({
  accept: "application/json",
  Authorization: `Bearer ${getUserDataFromLocalStorage().authToken}`,
});

export function resolveIndustryName(industryId, industries) {
  if (industryId == null || industryId === "") return "";
  const options = mapIndustryOptions(industries);
  const match = options.find((item) => String(item.id) === String(industryId));
  if (match?.name) return match.name;

  const raw = asList(industries).find(
    (industry) =>
      String(industry.industry_id ?? industry.industryId ?? industry.id) ===
      String(industryId),
  );
  return (
    raw?.industry_name ||
    raw?.industryName ||
    raw?.name ||
    raw?.label ||
    ""
  );
}

export function resolveRegionName(regionId, regions) {
  if (regionId == null || regionId === "") return "";
  const options = mapRegionOptions(regions);
  const match = options.find((item) => String(item.id) === String(regionId));
  if (match?.name) return match.name;

  const raw = asList(regions).find(
    (region) =>
      String(region.regionId ?? region.region_id ?? region.id) ===
      String(regionId),
  );
  return raw?.region || raw?.region_name || raw?.regionName || raw?.name || "";
}

function industryName(industryId, industries) {
  return resolveIndustryName(industryId, industries);
}

function regionName(regionId, regions) {
  return resolveRegionName(regionId, regions);
}

export function mapCustomerDetails(payload, industries = [], regions = []) {
  const summary = payload?.data?.summary ?? {};
  const customers = (payload?.data?.customers ?? []).map((customer) => ({
    id: customer.customerId,
    customerId: customer.customerId,
    customerCode: customer.customerCode,
    customerName: customer.customerName,
    industryId: customer.industryId ?? "",
    regionId: customer.regionId ?? "",
    industry: industryName(customer.industryId, industries),
    region: regionName(customer.regionId, regions),
    contactName: customer.contactName ?? "",
    businessEmail: customer.businessEmail ?? "",
    primaryContact: customer.contactName,
    status: customer.status,
    createdOn: customer.createdOn,
  }));

  return {
    summary: {
      totalCustomers: summary.totalCustomers ?? 0,
      active: summary.active ?? 0,
      inactive: summary.inactive ?? 0,
    },
    customers,
  };
}

function asList(data) {
  if (Array.isArray(data)) return data;
  const containers = [data, data?.data, data?.result, data?.payload];
  for (const container of containers) {
    if (Array.isArray(container)) return container;
    if (container && typeof container === "object") {
      const nested = Object.values(container).find(Array.isArray);
      if (nested) return nested;
    }
  }
  return [];
}

function optionId(item, keys) {
  for (const key of keys) {
    if (item?.[key] != null && item[key] !== "") return item[key];
  }
  return "";
}

function optionName(item, keys) {
  for (const key of keys) {
    if (item?.[key] != null && String(item[key]).trim() !== "") {
      return String(item[key]);
    }
  }
  return "";
}

export function mapIndustryOptions(data) {
  return asList(data)
    .map((item) => {
      const id = optionId(item, ["industry_id", "industryId", "id"]);
      const name = optionName(item, [
        "industry_name",
        "industryName",
        "name",
        "label",
      ]);
      return { id, name };
    })
    .filter((item) => item.id !== "" && item.name);
}

export function mapRegionOptions(data) {
  return asList(data)
    .map((item) => {
      const name =
        item.region_name || item.regionName || item.name || item.region || "";
      const countryCode = item.countryCode || item.country_code || "";
      return {
        id: optionId(item, ["id", "regionId", "region_id"]),
        name,
        label: countryCode ? `${name} - ${countryCode}` : name,
      };
    })
    .filter((item) => item.id !== "" && item.name);
}

export function toPayloadId(value) {
  if (typeof value === "number") return value;
  const text = String(value ?? "").trim();
  if (text !== "" && Number.isFinite(Number(text)) && String(Number(text)) === text) {
    return Number(text);
  }
  return text;
}

async function getJson(url, headers) {
  const response = await fetch(url, { method: "GET", headers });
  if (!response.ok) {
    throw new Error(`Error: ${response.status}`);
  }
  return response.json();
}

export const getIndustries = async () => {
  return getJson(`${BASE_URL}/knowledge/foundry/industries`, {
    ...getAuthHeaders(),
    accept: "*/*",
  });
};

export const getRegions = async () => {
  return getJson(`${BASE_URL}/directory/regions`, {
    ...getAuthHeaders(),
    accept: "*/*",
  });
};

function customerPayload(customer, { includeCustomerCode = false } = {}) {
  const payload = {
    customerName: customer.customerName.trim(),
    industryId: toPayloadId(customer.industryId),
    regionId: toPayloadId(customer.regionId),
    contactName: customer.contactName.trim(),
    businessEmail: customer.businessEmail.trim(),
  };

  if (includeCustomerCode) {
    payload.customerCode = String(customer.customerCode ?? "").trim();
  }

  return payload;
}

export const createCustomer = async (customer) => {
  const response = await fetch(`${BASE_URL}/directory/customers`, {
    method: "POST",
    headers: {
      ...getAuthHeaders(),
      "Content-Type": "application/json",
    },
    body: JSON.stringify(customerPayload(customer)),
  });

  if (!response.ok) {
    throw new Error(`Error: ${response.status}`);
  }

  const text = await response.text();
  if (!text) return null;
  return JSON.parse(text);
};

export const updateCustomer = async (customerId, customer) => {
  const response = await fetch(customerPath(customerId), {
    method: "PATCH",
    headers: {
      ...getAuthHeaders(),
      "Content-Type": "application/json",
    },
    body: JSON.stringify(customerPayload(customer, { includeCustomerCode: true })),
  });

  if (!response.ok) {
    throw new Error(`Error: ${response.status}`);
  }

  const text = await response.text();
  if (!text) return null;
  return JSON.parse(text);
};

export const getCustomerDetails = async (params = {}) => {
  const query = new URLSearchParams();
  if (params.status) query.set("status", params.status);

  const url = query.toString()
    ? `${BASE_URL}/directory/customers?${query.toString()}`
    : `${BASE_URL}/directory/customers`;

  const response = await fetch(url, {
    method: "GET",
    headers: getAuthHeaders(),
  });

  if (!response.ok) {
    throw new Error(`Error: ${response.status}`);
  }

  return response.json();
};

export function mapCustomer(payload) {
  const customer =
    payload?.data?.customer ??
    (payload?.data && !Array.isArray(payload.data) && payload.data.customerId != null
      ? payload.data
      : null) ??
    payload?.customer ??
    (payload?.customerId != null ? payload : {}) ??
    {};

  return {
    ...customer,
    id: customer.customerId ?? customer.id,
    customerId: customer.customerId ?? customer.id,
    customerCode: customer.customerCode ?? "",
    customerName: customer.customerName ?? "",
    industryId: customer.industryId ?? "",
    regionId: customer.regionId ?? "",
    description: customer.description ?? null,
    contactName: customer.contactName ?? "",
    designation: customer.designation ?? null,
    businessEmail: customer.businessEmail ?? "",
    phoneCountryCode: customer.phoneCountryCode ?? null,
    phoneNumber: customer.phoneNumber ?? null,
    addressLine1: customer.addressLine1 ?? null,
    addressLine2: customer.addressLine2 ?? null,
    city: customer.city ?? null,
    stateProvince: customer.stateProvince ?? null,
    country: customer.country ?? null,
    postalCode: customer.postalCode ?? null,
    website: customer.website ?? null,
    notes: customer.notes ?? null,
    status: customer.status ?? null,
    createdBy: customer.createdBy ?? null,
    createdOn: customer.createdOn ?? null,
    updatedBy: customer.updatedBy ?? null,
    updatedOn: customer.updatedOn ?? null,
  };
}

export const getCustomerById = async (customerId) => {
  const response = await fetch(customerPath(customerId), {
    method: "GET",
    headers: getAuthHeaders(),
  });

  if (!response.ok) {
    throw new Error(`Error: ${response.status}`);
  }

  return response.json();
};

function actionErrorMessage(data, fallback) {
  if (typeof data === "string" && data.trim()) return data;
  if (data && typeof data === "object") {
    return data.message || data.error || data.detail || data.details || data.title || fallback;
  }
  return fallback;
}

async function sendCustomerAction(url, method, headers) {
  const response = await fetch(url, { method, headers });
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

function customerPath(customerId) {
  return `${BASE_URL}/directory/customers/${encodeURIComponent(customerId)}`;
}

export const deactivateCustomer = async (customerId) => {
  return sendCustomerAction(customerPath(customerId), "DELETE", getAuthHeaders());
};

export const activateCustomer = async (customerId) => {
  return sendCustomerAction(`${customerPath(customerId)}/activate`, "POST", {
    ...getAuthHeaders(),
    "Content-Type": "application/json",
  });
};
