export function displayValue(value) {
  if (value == null || value === "") return "—";
  return String(value);
}

export function formatCreatedOn(value) {
  if (value == null || value === "") return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString();
}

export function formatTokenLimit(value) {
  if (value == null || value === "") return "—";
  const number = Number(value);
  if (!Number.isFinite(number)) return String(value);
  return number.toLocaleString();
}

export function formatProjectCount(value) {
  const count = Number(value);
  const safeCount = Number.isFinite(count) ? count : 0;
  return `${safeCount} Projects`;
}

export function uniqueValues(rows, key) {
  return [
    ...new Set(
      rows
        .map((row) => row[key])
        .filter((value) => value != null && String(value).trim() !== ""),
    ),
  ].sort((a, b) => String(a).localeCompare(String(b)));
}

export function buildCustomerNameMap(customersPayload) {
  const customers = customersPayload?.data?.customers ?? [];
  return customers.reduce((map, customer) => {
    const id = customer?.customerId ?? customer?.id;
    const name = customer?.customerName;
    if (id != null && name) {
      map[String(id)] = name;
    }
    return map;
  }, {});
}

export function resolveCustomerName(user, customerNameMap = {}) {
  if (user?.customerName) return user.customerName;
  if (user?.customerId == null) return null;
  return customerNameMap[String(user.customerId)] ?? null;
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

export function mapCustomerOptions(payload) {
  return asList(payload?.data?.customers ?? payload)
    .map((item) => ({
      id: optionId(item, ["customerId", "id"]),
      name: optionName(item, ["customerName", "name"]),
    }))
    .filter((item) => item.id !== "" && item.name);
}

export function mapProjectOptions(payload) {
  const list = Array.isArray(payload?.data)
    ? payload.data
    : asList(payload?.data?.projects ?? payload?.projects ?? payload);

  return list
    .map((item) => ({
      id: optionId(item, ["projectId", "id"]),
      name: optionName(item, ["projectName"]),
    }))
    .filter((item) => item.id !== "" && item.name);
}

export function mapRoleOptions(payload) {
  return asList(payload)
    .map((item) => ({
      id: optionId(item, ["id", "roleId"]),
      name: optionName(item, ["name", "roleName"]),
    }))
    .filter((item) => item.id !== "" && item.name);
}

export function mapRoleTitleOptions(payload) {
  return asList(payload)
    .map((item) => {
      const value = optionName(item, ["value", "name"]);
      return { id: value, name: value };
    })
    .filter((item) => item.name);
}

export function mapDomainOptions(payload) {
  return asList(payload?.domains ?? payload?.data?.domains ?? payload)
    .map((item) => ({
      id: optionId(item, ["domainId", "domain_id", "id"]),
      name: optionName(item, ["domainName", "domain_name", "name", "display_name"]),
    }))
    .filter((item) => item.id !== "" && item.name);
}

function extractProductLineList(payload) {
  if (Array.isArray(payload)) return payload;

  const persisted = payload?.persisted?.product_lines ?? [];
  const delta = payload?.canonical_delta?.product_lines ?? [];
  if (persisted.length || delta.length) {
    const byId = new Map();
    [...persisted, ...delta].forEach((item) => {
      const id = optionId(item, ["productLineId", "product_line_id", "id"]);
      if (id !== "" && !byId.has(String(id))) byId.set(String(id), item);
    });
    return Array.from(byId.values());
  }

  const candidates = [
    payload?.product_lines,
    payload?.productLines,
    payload?.data?.product_lines,
    payload?.data?.productLines,
  ];
  for (const candidate of candidates) {
    if (Array.isArray(candidate)) return candidate;
  }
  return asList(payload);
}

export function mapProductLineOptions(payload) {
  return extractProductLineList(payload)
    .map((item) => ({
      id: optionId(item, ["productLineId", "product_line_id", "id"]),
      name: optionName(item, [
        "productLineName",
        "product_line_name",
        "name",
        "display_name",
      ]),
    }))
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

export function extractProjectIds(projects = []) {
  if (!Array.isArray(projects)) return [];
  return projects
    .map((project) => {
      if (project == null) return "";
      if (typeof project === "number" || typeof project === "string") return project;
      return optionId(project, ["projectId", "id"]);
    })
    .filter((id) => id !== "" && id != null)
    .map((id) => String(id));
}

export function mapUserDetail(payload) {
  const user =
    payload?.data?.user ??
    payload?.data ??
    payload?.user ??
    (payload?.userId != null ? payload : null) ??
    {};

  return {
    userId: user.userId ?? user.id ?? null,
    fname: user.fname ?? "",
    lname: user.lname ?? "",
    email: user.email ?? "",
    tokenLimit: user.tokenLimit ?? null,
    customerId: user.customerId ?? null,
    customerName: user.customerName ?? null,
    domainId: user.domainId ?? user.domain ?? user.domain_id ?? null,
    productLineId:
      user.productLineId ?? user.productLine ?? user.product_line_id ?? null,
    projectCount: user.projectCount ?? 0,
    projects: user.projects ?? [],
    projectIds: extractProjectIds(user.projects ?? user.projectIds),
    roleId: user.roleId ?? null,
    roleName: user.roleName ?? null,
    status: user.status ?? "",
    createdOn: user.createdOn ?? null,
    phoneCountryCode: user.phoneCountryCode ?? "",
    phoneNumber: user.phoneNumber ?? "",
    jobTitle: user.jobTitle ?? "",
  };
}

export function formFromUser(user) {
  if (!user) {
    return {
      fname: "",
      lname: "",
      email: "",
      phoneCountryCode: "+91",
      phoneNumber: "",
      jobTitle: "",
      password: "",
      customerId: "",
      domainId: "",
      productLineId: "",
      projectIds: [],
      roleId: "",
      tokenLimit: "",
    };
  }

  const domainValue = user.domainId ?? user.domain ?? user.domain_id;
  const productLineValue =
    user.productLineId ?? user.productLine ?? user.product_line_id;

  return {
    fname: user.fname ?? "",
    lname: user.lname ?? "",
    email: user.email ?? "",
    phoneCountryCode: user.phoneCountryCode || "+91",
    phoneNumber: user.phoneNumber ?? "",
    jobTitle: user.jobTitle ?? "",
    password: "",
    customerId:
      user.customerId != null && user.customerId !== ""
        ? String(user.customerId)
        : "",
    domainId:
      domainValue != null && domainValue !== "" ? String(domainValue) : "",
    productLineId:
      productLineValue != null && productLineValue !== ""
        ? String(productLineValue)
        : "",
    projectIds: extractProjectIds(user.projects ?? user.projectIds),
    roleId:
      user.roleId != null && user.roleId !== "" ? String(user.roleId) : "",
    tokenLimit:
      user.tokenLimit == null || user.tokenLimit === ""
        ? ""
        : String(user.tokenLimit),
  };
}

export function mapUsersResponse(payload, customerNameMap = {}) {
  const summary = payload?.data?.summary ?? {};
  const pagination = payload?.data?.pagination ?? {};
  const users = (payload?.data?.users ?? []).map((user) => ({
    id: user.userId,
    userId: user.userId,
    fname: user.fname ?? "",
    lname: user.lname ?? "",
    fullName: user.fullName || [user.fname, user.lname].filter(Boolean).join(" ") || "—",
    email: user.email ?? "",
    tokenLimit: user.tokenLimit,
    phoneCountryCode: user.phoneCountryCode ?? "",
    phoneNumber: user.phoneNumber ?? "",
    jobTitle: user.jobTitle ?? "",
    customerId: user.customerId ?? null,
    customerName: resolveCustomerName(user, customerNameMap),
    projectCount: user.projectCount ?? 0,
    projects: user.projects ?? [],
    projectIds: extractProjectIds(user.projects ?? user.projectIds),
    roleId: user.roleId ?? null,
    roleName: user.roleName ?? null,
    status: user.status ?? "",
    createdOn: user.createdOn ?? null,
  }));

  return {
    summary: {
      totalUsers: summary.totalUsers ?? 0,
      activeUsers: summary.activeUsers ?? 0,
      inactive: summary.inactive ?? 0,
    },
    pagination: {
      page: pagination.page ?? 1,
      pageSize: pagination.pageSize ?? 10,
      total: pagination.total ?? users.length,
      from: pagination.from ?? 0,
      to: pagination.to ?? 0,
    },
    users,
  };
}
