import React from "react";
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

const AssessmentStandardsSelector = ({
  standards,
  selected,
  setSelected,
  run,
  running,
  storyId = "",
  onClick

}) => {
  const handleToggle = (id) => {
    setSelected((prev) =>
      prev.includes(id)
        ? prev.filter((x) => x !== id)
        : [...prev, id]
    );
  };



  return (
    <Card
      sx={{
        p: 2, mb: 2,
        borderRadius: "0.85rem",
        boxShadow: 1,
        fontSize: "0.975rem",
        fontFamily: "'DM Sans', system-ui, sans-serif !important",
        "&, & *": {
          fontFamily: "'DM Sans', system-ui, sans-serif !important",
        },


      }}
    >
      <CardContent>

        <Typography variant="h6" fontSize="1.35rem" fontWeight={700}>
          Select Assessment Standards
        </Typography>
        <Typography variant="body2" fontSize="0.975rem" color="text.secondary" mb={2} mt={1}>
         Choose the frameworks against which to evaluate story <b style={{ textDecoration: 'underline', fontSize: "0.975rem" }}>
  {storyId?.toUpperCase()}
</b>
        </Typography>


        <Box
          sx={{
            display: "flex",
            gap: 1.5,
            flexWrap: "wrap",
            mt: 1
          }}
        >
          {standards.map((s) => {
            const active = selected.includes(s.id);
            const Icon = s.icon;

            return (
              <Box
                key={s.id}
                onClick={() => handleToggle(s.id)}
                sx={{
                  p: 1.5,
                  px: 2,
                  borderRadius: "0.6rem",
                  cursor: "pointer",
                  minWidth: 180,
                  display: "flex",
                  alignItems: "center",
                  gap: 1.5,
                  border: "1.5px solid",
                  borderColor: active ? "primary.main" : "divider",
                  bgcolor: active ? "#F5F3FF" : "background.paper",
                  transition: "0.2s",
                  "&:hover": {
                    borderColor: "primary.main",
                  },
                }}
              >



                <Box
                  sx={{
                    display: "flex",
                    alignItems: "center",
                  }}
                >
                  <Icon
                    sx={{ color: "#6b2bda", fontSize: "1.6rem" }}
                  />
                </Box>


                <Box>
                  <Typography
                    fontSize="0.9125rem"
                    fontWeight={700}
                    color={active ? "#6b2bda" : "text.primary"}
                  >
                    {s.label}
                  </Typography>
                  <Typography fontSize="0.7875rem" color="text.secondary">
                    {s.desc}
                  </Typography>
                </Box>


                {active && (
                  <Chip
                    label="✓"
                    size="small"
                    color="#6b2bda"
                    sx={{
                      ml: "auto",
                      height: "1.35rem",
                      fontSize: "0.725rem",
                      borderRadius: "0.725rem",
                    }}
                  />
                )}
              </Box>
            );
          })}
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
              backgroundColor: '#7c3aed',
              fontSize: "0.975rem",
              borderRadius: "0.6rem",
              '&:hover': {
                backgroundColor: '#6b2bda',
              },
            }}
            variant="contained"
            onClick={() => run("initiate", 0)}
            disabled={!selected.length || running}
          >
            <Box display="flex" alignItems="center" gap={1}>
              {running ? (
                <>
                  <HourglassTopIcon sx={{ fontSize: "1.225rem" }} />
                  Running Assessment…
                </>
              ) : (
                <>
                  <PlayArrowOutlinedIcon sx={{ fontSize: "1.225rem" }} />
                  Run Assessment
                </>
              )}
            </Box>
          </Button>
        </Box>
      </CardContent>
    </Card>
  );
};

export default AssessmentStandardsSelector;