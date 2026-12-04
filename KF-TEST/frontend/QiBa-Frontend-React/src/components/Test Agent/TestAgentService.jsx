const BASE_URL = import.meta.env;
import getUserDataFromLocalStorage from '../LocalStorage/localStorageService';

// Fetch all agent
export const fetchAgent = async () => {
  const response = await fetch(BASE_URL.VITE_STREAM_V2_API_BASE_URL + '/workspace/assistants', {
    method: 'GET',
    headers: {
      'Authorization': 'Bearer ' + getUserDataFromLocalStorage().authToken,
    }
  });
  if (!response.ok) throw new Error('Failed to fetch space');
  return response.json();
};

export const agentChat = async (value) => {
  const response = await fetch(BASE_URL.VITE_AGENT_STREAM_API_URL + '/agents/qe-maturity', {
    method: 'POST',
    body: JSON.stringify({"issue": value }),
    headers: {
      'Authorization': `Bearer ` + getUserDataFromLocalStorage().authToken,
      'Content-Type': 'application/json'
    }
  });

  if (!response.ok) throw new Error('Stream failed');
  return response.json();

  // event stream logic
  // const reader = response.body.getReader();
  // const decoder = new TextDecoder('utf-8');
  // let buffer = '';

  // return reader.read().then(function process({ done, value }) {
  //   if (done) return;

  //   buffer += decoder.decode(value, { stream: true });
  //   const lines = buffer.split('\n');
  //   buffer = lines.pop(); // keep incomplete line

  //   lines.forEach(line => {
  //     const clean = line.startsWith('data:') ? line.slice(5).trim() : line.trim();
  //     if (clean && onMessage) onMessage(clean);
  //   });

  //   return reader.read().then(process);
  // });
};


export const agentCall = async (url, payload) => {
  const isFormData = payload instanceof FormData;
  const headers = {
    Authorization: 'Bearer ' + getUserDataFromLocalStorage().authToken,
    accept: 'application/json'
  };
  if (!isFormData) {
    headers['Content-Type'] = 'application/json';
  }
  const response = await fetch(url, {
    method: 'POST',
    headers,
    body: payload,
  });

  if (!response.ok) throw new Error('Failed to uplift issue');
  return response.json();
};



export async function streamAgentChat({ url, payload, signal, onChunk, onComplete, onError, }) {
  let accumulatedMessage = '';

  try {
    const response = await fetch(url, {
      method: 'POST',
      body: payload,
      headers: {
        'Authorization':'Bearer ' + getUserDataFromLocalStorage().authToken,
      },
      signal
    });

    if (!response.ok || !response.body) {
      throw new Error(`Network error: ${response.status}`);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split('\n');
      buffer = lines.pop(); // keep incomplete line for next chunk

      for (const line of lines) {
        if (line.startsWith('data:')) {
          try {
            const json = JSON.parse(line.slice(5).trim());
            if (json.token !== undefined) {
              accumulatedMessage += json.token;
              if (typeof onChunk === 'function') {
                onChunk(json.token, accumulatedMessage);
              }
            }
          } catch (err) {
            console.warn('Invalid JSON chunk:', line);
          }
        }
      }
    }

    if (typeof onComplete === 'function') {
      onComplete();
    }
  } catch (err) {
    console.error('Stream error:', err);
    onError?.(err);
  }
}

export const test_case_gen_v2 = async (url, payload,signal) => {
  const headers = {
    Authorization: 'Bearer ' + getUserDataFromLocalStorage().authToken,
  };
  const response = await fetch(url, {
    method: 'POST',
    headers,
    body: payload,
    signal
  });

  if (!response.ok) throw new Error();
  return response.json();
};

export const test_case_scenario_creation = async (url, payload,signal) => {
  const headers = {
    Authorization: 'Bearer ' + getUserDataFromLocalStorage().authToken,
  };
  const response = await fetch(url, {
    method: 'POST',
    headers,
    body: payload,
    signal
  });

  if (!response.ok) throw new Error();
  return response.json();
};
