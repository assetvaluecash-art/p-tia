import React, { useState } from "react";
import { Box, Typography, CircularProgress } from "@mui/material";
import { fetchEvaluationReportData } from "./EvaluationReport";
import { showAlert } from "../../../../common/AlertMessage";
import CopyrightOutlinedIcon from "@mui/icons-material/CopyrightOutlined";

const ConfidenceTrigger = ({ eval_id, url= '/s2d/get_eval_response_api', setReportData, setReportOpen }) => {
  const [loading, setLoading] = useState(false);

  const handleClick = async () => {
    if (loading) return;
    setLoading(true);
    try {
      console.log(url);
      const normalized = await fetchEvaluationReportData(eval_id, url);
      console.log(normalized);
      setReportData(normalized);
      setReportOpen(true);
    } catch (err) {
      console.error("Failed to load evaluation report:", err);
      showAlert(
        err?.response?.data?.message ||
          err?.response?.data?.detail ||
          err?.message ||
          "Failed to load evaluation report.",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <Box
      sx={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        pl: 1,
      }}
    >
      {loading ? (
        <CircularProgress
          size={18}
          thickness={5}
          sx={{
            "& .MuiCircularProgress-circle": {
              stroke: "#059669",
            },
          }}
        />
      ) : (
        <CopyrightOutlinedIcon
          onClick={handleClick}
          sx={{ color: "#059669" }}
          className="cursor-pointer"
        />
      )}
    </Box>
  );
};

export default ConfidenceTrigger;
