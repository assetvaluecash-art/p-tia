import { useEffect, useRef } from "react";
import { Box, Typography, Paper } from "@mui/material";
import AnimatedDots from "../AnimatedDots";

const S2DStreamStatusViewer = ({ logs, isError, expandStepper }) => {
  // const allLogs = logs;
  const allLogs = logs.slice(-3);
  const containerRef = useRef(null);
  const bottomRef = useRef(null);

  const formatLog = (text = "") => {
    if (typeof text !== "string") return "Data Mismatch";

    return text
      .replace(/_/g, " ")
      .replace(/\b\w/g, (char) => char.toUpperCase());
  };

  useEffect(() => {
    if (bottomRef.current) {
      bottomRef.current.scrollIntoView({ behavior: "smooth", block: "end" });
    }
  }, [logs]);

  return (
    <Box
      ref={containerRef}
      sx={{
        p: 2,
        height: expandStepper ? "60vh" : "76vh",
        // height: "100%",
        overflowY: "auto",
        background: "#f9fafb",
        fontFamily: "'DM Sans', system-ui, sans-serif !important",
        "& *": {
          fontFamily: "'DM Sans', system-ui, sans-serif !important",
        },
        scrollbarWidth: "none",
        "&::-webkit-scrollbar": {
          display: "none",
        },
        msOverflowStyle: "none",
      }}
    >
      {allLogs.length === 0 ? (
        <Typography
          sx={{
            width: "100%",
            color: "#e6ca2c",
            fontWeight: 600,
            fontSize: "0.9125rem",
          }}
        >
          Connecting
          {!isError && <AnimatedDots interval={500} />}
        </Typography>
      ) : (
        allLogs.map((log, index) => {
          const isLast = index === allLogs.length - 1;

          return (
            <Typography
              key={index}
              sx={{
                width: "100%",
                color: isLast ? "#e6ca2c" : "success.main",
                fontWeight: isLast ? 700 : 500,
                fontSize: "0.9125rem",
              }}
            >
              {formatLog(log)}

              {isLast && !isError && <AnimatedDots interval={500} />}
            </Typography>
          );
        })
      )}
      <div ref={bottomRef} />
    </Box>
  );
};

export default S2DStreamStatusViewer;
