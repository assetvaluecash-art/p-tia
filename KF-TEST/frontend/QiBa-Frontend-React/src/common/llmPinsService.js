import getUserDataFromLocalStorage from "../components/LocalStorage/localStorageService";

const BASE_URL = import.meta.env.VITE_PULSE;

export const getLlmGovernance = async (days) => {
  const { authToken } = getUserDataFromLocalStorage();
  const response = await fetch(
    `${BASE_URL}/observability/litellm/governance?days=${days}`,
    {
      method: "GET",
      headers: {
        Authorization: `Bearer ${authToken}`,
        Accept: "application/json",
      },
    }
  );
  if (!response.ok) {
    throw new Error("Failed to fetch LLM governance data");
  }
  return response.json();
};
