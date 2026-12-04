import { useState, useRef } from "react";
import { startStreaming } from "./s2dService";

export const getReadableStatus = (data) => {

  const latestMessage =
    data?.history?.length > 0
      ? data.history[data.history.length - 1]?.message
      : null;

  return latestMessage || data?.message || data?.status || "Status Missing";
};

export const usePostStream = () => {
  const [logs, setLogs] = useState([]);
  const [result, setResult] = useState(null);
  const [isCompleted, setIsCompleted] = useState(false);
  const [isError, setIsError] = useState(false);

  const streamIdRef = useRef(0);

  const start = async (payload = {}) => {
    const currentStreamId = ++streamIdRef.current;

    setLogs([]);
    setResult(null);
    setIsCompleted(false);
    setIsError(false);

    await startStreaming({
      ...payload,

      onMessage: (data) => {
        if (streamIdRef.current !== currentStreamId) return;

      
        const msg = getReadableStatus(data);
      
        setLogs((prev) => [...prev, msg]);
      },

      onComplete: (data) => {
        if (streamIdRef.current !== currentStreamId) return;

      
        setLogs((prev) => [...prev, "Completed successfully"]);
        setResult(data?.result ?? data);
        setIsCompleted(true);
        setIsError(false);
      },

      onError: (err) => {
        if (streamIdRef.current !== currentStreamId) return;

        console.log("stream error", err);
        setLogs((prev) => [
          ...prev,
          err?.response?.data?.detail || err?.message || "Something went wrong",
        ]);

        if (err?.response?.status !== 404) {
          setIsError(true);
        }
      },
    });
  };

  const stop = () => {
    streamIdRef.current += 1;
  };

  return { logs, result, isCompleted, isError, start, stop };
};