const BASE_URL = import.meta.env.VITE_STREAM_API_URL;

export const atlasService = {
  getDomainLabelCounts: async () => {
    const res = await fetch(`${BASE_URL}/atlas/getDomainLabelCounts`, {
      method: "GET",
      headers: { "Content-Type": "application/json" },
    });

    if (!res.ok) {
      throw new Error(`HTTP error! Status: ${res.status}`);
    }

    return res.json();
  },

  getDomainSummary: async (domain) => {
    const res = await fetch(`${BASE_URL}/atlas/getDomainSummary/${domain}`, {
      method: "GET",
      headers: { "Content-Type": "application/json" },
    });

    if (!res.ok) {
      throw new Error(`HTTP error! Status: ${res.status}`);
    }

    return res.json();
  },

  getDomainGraphStats: async (domain) => {
  const res = await fetch(`${BASE_URL}/atlas/getDomainGraphStats?domain=${domain}`, {
    method: "GET",
    headers: { "Content-Type": "application/json" },
  });

  if (!res.ok) {
    throw new Error(`HTTP error! Status: ${res.status}`);
  }

  return res.json();
},

getProductLineFunctionsAndSubFunctions: async (domain, productLine) => {
  const res = await fetch(
    `${BASE_URL}/atlas/getProductLineFunctionsAndSubFunctions?domain=${domain}&productLine=${productLine}`,
    {
      method: "GET",
      headers: { "Content-Type": "application/json" },
    }
  );

  if (!res.ok) {
    throw new Error(`HTTP error! Status: ${res.status}`);
  }

  return res.json();
},

getGroupedNodeInfo: async (domain, label) => {
  const res = await fetch(
    `${BASE_URL}/atlas/getGroupedNodeInfo?domain=${domain}&label=${label}`,
    {
      method: "GET",
      headers: { "Content-Type": "application/json" },
    }
  );

  if (!res.ok) {
    throw new Error(`HTTP error! Status: ${res.status}`);
  }

  return res.json();
},

getFullSpineHierarchy: async (domain) => {
  const res = await fetch(
    `${BASE_URL}/atlas/getProductLineFunctionsSubfunctionsByDomain?domain=${domain}`,
    {
      method: "GET",
      headers: { "Content-Type": "application/json" },
    }
  );

  if (!res.ok) {
    throw new Error(`HTTP error! Status: ${res.status}`);
  }

  return res.json();
},

getNodeGraphByName: async (domain, name) => {
  const res = await fetch(
    `${BASE_URL}/atlas/getNodeAndRelationshipsByNameDomainV2?name=${encodeURIComponent(name)}&domain=${domain}`,
    {
      method: "GET",
      headers: { "Content-Type": "application/json" },
    }
  );

  if (!res.ok) {
    throw new Error(`HTTP error! Status: ${res.status}`);
  }

  return res.json();
},

getRelatedNodesByNameDomainV3: async (domain, name) => {
  const res = await fetch(
    `${BASE_URL}/atlas/getRelatedNodesByNameDomainV3?name=${encodeURIComponent(name)}&domain=${domain}`,
    {
      method: "GET",
      headers: { "Content-Type": "application/json" },
    }
  );

  if (!res.ok) {
    throw new Error(`HTTP error! Status: ${res.status}`);
  }

  return res.json();
}
};