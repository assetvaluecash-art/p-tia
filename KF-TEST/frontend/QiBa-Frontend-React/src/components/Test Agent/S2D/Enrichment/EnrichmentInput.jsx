import React, { useState } from "react";
import {
  Card,
  CardContent,
  Typography,
  Box,
  Chip,
  Button,
} from "@mui/material";

import PlayArrowOutlinedIcon from "@mui/icons-material/PlayArrowOutlined";
import HourglassTopIcon from "@mui/icons-material/HourglassTop";

const PURPLE = "#7c3aed";
const LIGHT_PURPLE = "#F5F3FF";
const BORDER = "#e2e8f0";

const ToggleChip = ({ label, value, onToggle }) => (
  <Box
    onClick={onToggle}
    sx={{
      display: "flex",
      alignItems: "center",
      gap: 1,
      px: 2.5,
      py: 1.5,
      borderRadius: "0.6rem",
      cursor: "pointer",
      border: "0.19375rem solid",
      borderColor: value ? PURPLE : BORDER,
      bgcolor: value ? LIGHT_PURPLE : "background.paper",
      transition: "all 0.18s",
      "&:hover": { borderColor: PURPLE },
    }}
  >
    <Typography
      fontSize="0.85rem"
      fontWeight={600}
      color={value ? PURPLE : "text.primary"}
      component="span"
    >
      {label}
    </Typography>
    <Chip
      label="✓"
      size="small"
      sx={{
        ml: "auto",
        height: "1.35rem",
        fontSize: "0.6rem",
        visibility: value ? "visible" : "hidden",
      }}
    />
  </Box>
);

const EnrichmentInput = ({
  impactedPathFlag,
  setImpactedPathFlag,
  nfrsFlag,
  setNfrsFlag,
  running,
  run,
  storyId = "",
}) => {
  return (
    <Card
      sx={{
        p: 2,
        mb: 2,
        borderRadius: "0.85rem",
        boxShadow: 1,
        fontFamily: "'DM Sans', system-ui, sans-serif !important",
        fontSize: "0.975rem",
        "&, & *": {
          fontFamily: "'DM Sans', system-ui, sans-serif !important",
        },
      }}
    >
      <CardContent>
        <Typography variant="h6" fontWeight={700} fontSize="1.35rem">
          Enrichment Inputs
        </Typography>

        <Box sx={{ mt: 2, maxWidth: "50%" }}>
          <ToggleChip
            label={<>Should the system analyse the Impacted Areas?</>}
            value={impactedPathFlag === true}
            onToggle={() => setImpactedPathFlag((v) => !v)}
          />
        </Box>

        <Box sx={{ mt: 2, maxWidth: "50%" }}>
          <ToggleChip
            label={<>Should the system generate NFRs?</>}
            value={nfrsFlag === true}
            onToggle={() => setNfrsFlag((v) => !v)}
          />
        </Box>

        <Box
          sx={{
            mt: 1.5,
            display: "flex",
            justifyContent: "flex-end",
          }}
        >
          <Button
            sx={{
              backgroundColor: "#7c3aed",
              fontSize: "0.975rem",
              borderRadius: "0.6rem",
              "&:hover": {
                backgroundColor: "#6b2bda",
              },
            }}
            variant="contained"
            onClick={() => run("initiate", 1)}
          >
            <Box display="flex" alignItems="center" gap={1}>
              {running ? (
                <>
                  <HourglassTopIcon sx={{ fontSize: "1.225rem" }} />
                  Running Enrichment {running}
                </>
              ) : (
                <>
                  <PlayArrowOutlinedIcon sx={{ fontSize: "1.225rem" }} />
                  Run Enrichment
                </>
              )}
            </Box>
          </Button>
        </Box>
      </CardContent>
    </Card>
  );
};

export default EnrichmentInput;
