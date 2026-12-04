import getUserDataFromLocalStorage from "../components/LocalStorage/localStorageService";
const BASE_URL = import.meta.env.VITE_PULSE;


export const getTokenUsage = async () => {
  const response = await fetch(`${BASE_URL}/observability/litellm/usage`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${getUserDataFromLocalStorage().authToken}`,
      Accept: "application/json",
    },
  });

  if (!response.ok) {
    throw new Error(`Token usage request failed with status ${response.status}`);
  }

  return response.json();
};