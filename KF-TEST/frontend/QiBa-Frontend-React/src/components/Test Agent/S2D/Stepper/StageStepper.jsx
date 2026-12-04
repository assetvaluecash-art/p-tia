import React from "react";
import {
  Stepper,
  Step,
  StepLabel,
  StepConnector,
  stepConnectorClasses,
  Typography,
  Box,
} from "@mui/material";
import { styled } from "@mui/material/styles";
import CheckIcon from "@mui/icons-material/Check";
import ErrorIcon from "@mui/icons-material/Error";
import HourglassTopIcon from "@mui/icons-material/HourglassTop";
import QueryBuilderOutlinedIcon from "@mui/icons-material/QueryBuilderOutlined";
import SkipNextIcon from "@mui/icons-material/SkipNext";

const STEP_ICON_SIZE = "1.725rem"; // 26px @ 16px root — scales with rem

const CustomConnector = styled(StepConnector)(({ theme }) => ({
  [`&.${stepConnectorClasses.alternativeLabel}`]: {
    top: `calc(${STEP_ICON_SIZE} / 2)`,
  },
  [`& .${stepConnectorClasses.line}`]: {
    borderTopWidth: 2,
    borderColor: theme.palette.divider,
  },
}));

const StageStepper = ({ stages, current, completed, onSelect }) => {
  return (
    <Stepper
      activeStep={current}
      alternativeLabel
      connector={<CustomConnector />}
      sx={{
        width: "100%",
        fontFamily: "'DM Sans', system-ui, sans-serif !important",
        "&, & *": {
          fontFamily: "'DM Sans', system-ui, sans-serif !important",
        },
      }}
    >
      {stages.map((s, idx) => {
        const isClickable =
          s.status.toUpperCase() !== "N/A" &&
          s.status?.toUpperCase() !== "SKIPPED_WITHOUT_UPLIFT" &&
          s.status?.toUpperCase() !== "SKIPPED"

        return (
          <Step
            key={s.id}
            disabled={!isClickable}
            onClick={() => isClickable && onSelect(s)}
            sx={{
              cursor: isClickable ? "pointer" : "not-allowed",
              opacity: s.status.toUpperCase() === "N/A" ? 0.7 : 1,
            }}
          >
            <StepLabel
              sx={{
                "& .MuiStepLabel-iconContainer": {
                  paddingRight: 0,
                },
              }}
              StepIconComponent={() => {
                let bg = "divider";
                let color = "#fff";
                let content = s.id + 1;

                switch (s.status.toUpperCase()) {
                  case "SUCCESS":
                  case "COMPLETED":
                  case "SKIPPED_WITH_UPLIFT":
                    bg = "success.main";
                    content = "✓";
                    break;

                  case "PENDING":
                    bg = "primary.main";
                    content = s.id + 1;
                    break;

                  case "PROCESSING":
                    bg = "#e6ca2c";
                    content = <QueryBuilderOutlinedIcon />;
                    break;

                  case "FAIL":
                  case "FAILED":
                    bg = "error.main";
                    content = "!";
                    break;

                  case "SKIPPED":
                  case "SKIPPED_WITHOUT_UPLIFT":
                    bg = "grey.500";
                    content = <SkipNextIcon />;
                    break;

                  default:
                    break;
                }

                return (
                  <Box
                    sx={{
                      width: STEP_ICON_SIZE,
                      height: STEP_ICON_SIZE,
                      minWidth: STEP_ICON_SIZE,
                      minHeight: STEP_ICON_SIZE,
                      borderRadius: "50%",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      boxSizing: "border-box",
                      flexShrink: 0,
                      overflow: "hidden",
                      fontSize: "0.85rem",
                      lineHeight: 1,
                      fontWeight: 700,
                      bgcolor: bg,
                      color: color,
                      "& .MuiSvgIcon-root": {
                        fontSize: `calc(${STEP_ICON_SIZE} * 0.55)`,
                        width: `calc(${STEP_ICON_SIZE} * 0.55)`,
                        height: `calc(${STEP_ICON_SIZE} * 0.55)`,
                      },
                    }}
                  >
                    {content}
                  </Box>
                );
              }}
            >
              <Box textAlign="center">
                <Typography
                  fontSize="0.9125rem"
                  fontWeight={600}
                  color={
                    // s.status.toUpperCase() === "PENDING"
                    //     ? "primary.main"
                    //     : s.status.toUpperCase() === "COMPLETED"
                    //         ? "text.primary"
                    //         : s.status.toUpperCase() === "FAILED"
                    //             ? "error.main"
                    //             : s.status.toUpperCase() === "PROCESSING"
                    //                 ? "warning.main"
                    //                 : "text.disabled"

                    s.status.toUpperCase() === "N/A"
                      ? "text.disabled"
                      : "text.primary"
                  }
                >
                  {s.label}
                </Typography>

                <Typography fontSize="0.7875rem" color="text.disabled">
                  {s.sub}
                </Typography>
              </Box>
            </StepLabel>
          </Step>
        );
      })}
    </Stepper>
  );
};

export default StageStepper;