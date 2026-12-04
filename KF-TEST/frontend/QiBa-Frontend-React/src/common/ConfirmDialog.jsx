import React from "react";
import {
  Modal,
  Box,
  Button,
  Stack,
  Backdrop,
  Typography,
  IconButton,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";

const style = {
  position: "absolute",
  top: "50%",
  left: "50%",
  transform: "translate(-50%, -50%)",
  width: 460,
  maxWidth: "calc(100% - 32px)",
  bgcolor: "background.paper",
  borderRadius: "8px",
  boxShadow: 24,
  p: 2.5,
  outline: "none",
  fontFamily: '"Montserrat", sans-serif',
};

const ConfirmDialog = ({
  open = false,
  title = "",
  message = "",
  confirmLabel = "Confirm",
  onConfirm,
  onCancel,
}) => {
  return (
    <Modal
      open={open}
      onClose={onCancel}
      closeAfterTransition
      aria-labelledby="confirm-dialog-title"
      aria-describedby="confirm-dialog-message"
      slots={{ backdrop: Backdrop }}
      slotProps={{
        backdrop: {
          timeout: 500,
        },
      }}
    >
      <Box sx={style}>
        <IconButton
          onClick={onCancel}
          aria-label="Close"
          sx={{
            position: "absolute",
            top: 8,
            right: 8,
            color: "#6b7280",
          }}
        >
          <CloseIcon />
        </IconButton>
        <Typography
          id="confirm-dialog-title"
          component="h2"
          sx={{
            m: 0,
            mb: 1.25,
            pr: 4,
            fontSize: 18,
            fontWeight: 700,
            lineHeight: 1.3,
            color: "#111827",
            fontFamily: "inherit",
          }}
        >
          {title}
        </Typography>
        <Typography
          id="confirm-dialog-message"
          sx={{
            m: 0,
            fontSize: 14,
            fontWeight: 500,
            lineHeight: 1.55,
            color: "#555555",
            fontFamily: "inherit",
          }}
        >
          {message}
        </Typography>
        <Stack
          direction="row"
          spacing={1.5}
          sx={{ mt: 2.5, justifyContent: "flex-end" }}
        >
          <Button
            variant="contained"
            onClick={onConfirm}
            sx={{
              minWidth: 88,
              textTransform: "none",
              fontWeight: 600,
              fontFamily: "inherit",
              backgroundColor: "#005188",
              boxShadow: "none",
              "&:hover": {
                backgroundColor: "#003f69",
                boxShadow: "none",
              },
            }}
          >
            {confirmLabel}
          </Button>
        </Stack>
      </Box>
    </Modal>
  );
};

export default ConfirmDialog;
