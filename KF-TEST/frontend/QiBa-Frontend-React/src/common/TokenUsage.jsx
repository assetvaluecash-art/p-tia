import React, { useEffect, useMemo } from "react";
import { useDispatch, useSelector } from "react-redux";
import {
  Box,
  Typography,
  CircularProgress,
  IconButton,
  Tooltip,
  useTheme,
} from "@mui/material";
import RefreshIcon from "@mui/icons-material/Refresh";
import BubbleChartOutlinedIcon from "@mui/icons-material/BubbleChart";
import { getTokenUsage } from "./tokenUsageService.js";
import {
  setTokenUsage,
  setTokenUsageLoading,
  setTokenUsageError,
} from "./tokenUsageSlice.js";

const POLL_INTERVAL_MS = 2 * 60 * 1000;
let pollIntervalId = null;
let subscriberCount = 0;

const TokenUsage = () => {
  const theme = useTheme();
  const dispatch = useDispatch();
  const { tokenCount,user_monthly_token_limit, loading, error } = useSelector(
    (state) => state.tokenUsage,
  );

  const tokenCountColor = useMemo(() => {
    if (
      tokenCount == null ||
      user_monthly_token_limit == null ||
      user_monthly_token_limit <= 0
    ) {
      return "#374151";
    }

    const usagePercent = (tokenCount / user_monthly_token_limit) * 100;

    if (usagePercent >= 90) {
      return theme.palette.error.main;
    }

    if (usagePercent >= 75) {
      return "#e6ca2c";
    }

    return "#374151";
  }, [tokenCount, user_monthly_token_limit, theme.palette.error.main]);

  const fetchTokenUsage = async () => {
    dispatch(setTokenUsageLoading(true));
    try {
      const data = await getTokenUsage();
      dispatch(setTokenUsage(data));
    } catch (err) {
      dispatch(setTokenUsageError(true));
    } finally {
      dispatch(setTokenUsageLoading(false));
    }
  };

  useEffect(() => {
    fetchTokenUsage();

    subscriberCount += 1;

    if (subscriberCount === 1 && !pollIntervalId) {
      pollIntervalId = setInterval(() => {
        fetchTokenUsage();
      }, POLL_INTERVAL_MS);
    }

    return () => {
      subscriberCount -= 1;

      if (subscriberCount <= 0 && pollIntervalId) {
        clearInterval(pollIntervalId);
        pollIntervalId = null;
        subscriberCount = 0;
      }
    };
  }, []);

  return (
    <Box
      sx={{
        display: "flex",
        alignItems: "center",
        gap: 0.75,
        px: 1.25,
        py: 0.5,
        borderRadius: "999px",
        border: "1px solid #E5E7EB",
        bgcolor: "#F9FAFB",
        minWidth: "fit-content",
      }}
    >
      <BubbleChartOutlinedIcon sx={{ color: "#6B7280", fontSize: "1.5rem" }} />

      {error ? (
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            width: 16,
            height: 16,
            borderRadius: "50%",
            bgcolor: "#FEE2E2",
            flexShrink: 0,
          }}
        >
          <Typography
            sx={{
              fontSize: "0.75rem",
              fontWeight: 700,
              lineHeight: 1,
              color: "#EF4444",
              fontFamily: "'DM Sans', system-ui, sans-serif !important",
            }}
          >
            !
          </Typography>
        </Box>
      ) : tokenCount != null && user_monthly_token_limit != null ? (
        <Typography
          variant="body2"
          sx={{
            color: "#374151",
            fontSize: "0.75rem",
            fontWeight: 600,
            fontFamily: "'DM Sans', system-ui, sans-serif !important",
            whiteSpace: "nowrap",
          }}
        >
          Tokens Used :{" "}
          <Box component="span" sx={{ color: tokenCountColor }}>
            {tokenCount.toLocaleString()}
          </Box>{" "}
          / {user_monthly_token_limit.toLocaleString()}
        </Typography>
      ) : (
        <Typography
          variant="body2"
          sx={{
            color: "#6B7280",
            fontSize: "0.75rem",
            fontFamily: "'DM Sans', system-ui, sans-serif !important",
          }}
        >
          —
        </Typography>
      )}

      <Tooltip title="Refresh token usage">
        <span>
          <IconButton
            aria-label="refresh-token-usage"
            size="small"
            onClick={fetchTokenUsage}
            disabled={loading}
            sx={{ p: 0.25 }}
          >
            {loading ? (
              <CircularProgress size={14} sx={{ color: "#6B7280" }} />
            ) : (
              <RefreshIcon sx={{ fontSize: "0.9rem", color: "#6B7280" }} />
            )}
          </IconButton>
        </span>
      </Tooltip>
    </Box>
  );
};

export default TokenUsage;
