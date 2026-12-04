import React, { useState } from "react";
import {
  Box,
  Typography,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
} from "@mui/material";

const StoryCard = ({ title, description }) => {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Box
        sx={{
          border: "1px solid #e5e7eb",
          borderRadius: "0.725rem",
          padding: 2,
          background: "#fff",
          fontSize: "0.975rem",
        }}
      >
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 1,
          }}
        >
          <Typography
            sx={{
              fontSize: "1.1rem",
              fontWeight: 700,
            }}
          >
            {title}
          </Typography>

          {description && (
            <Button
              size="small"
              sx={{
                textTransform: "none",
                padding: 0,
                minWidth: "auto",
                fontSize: "0.975rem",
              }}
              onClick={() => setOpen(true)}
            >
              See more
            </Button>
          )}
        </Box>
      </Box>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        fullWidth
        maxWidth="md"
        PaperProps={{
          sx: {
            borderRadius: "0.725rem",
          },
        }}
        sx={{
          fontFamily: "'DM Sans', system-ui, sans-serif !important",
          "& *": {
            fontFamily: "'DM Sans', system-ui, sans-serif !important",
          },
        }}
      >
        <DialogTitle sx={{ fontSize: "1.35rem", fontWeight: 700 }}>
          {title}
        </DialogTitle>

        <DialogContent
          dividers
          sx={{
            maxHeight: "70vh",
            overflowY: "auto",
            scrollbarWidth: "none", // Firefox
            msOverflowStyle: "none", // IE/Edge

            "&::-webkit-scrollbar": {
              display: "none", // Chrome/Safari
            },
          }}
        >
          <Typography
            sx={{
              whiteSpace: "pre-line",
              fontSize: "0.975rem",
              color: "#374151",
            }}
          >
            {description}
          </Typography>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default StoryCard;
