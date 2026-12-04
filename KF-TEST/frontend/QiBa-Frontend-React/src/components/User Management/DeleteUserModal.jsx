import React from "react";
import { Modal, Box, Button } from "@mui/material";

const style = {
  position: "absolute",
  top: "50%",
  left: "50%",
  transform: "translate(-50%, -50%)",
  width: 450,
  maxHeight: "90vh",
  bgcolor: "background.paper",
  borderRadius: 2,
  boxShadow: 24,
  p: 3,
  outline: "none",
  overflowY: "auto",
  "&::-webkit-scrollbar": {
    width: 0,
    height: 0,
  },
  scrollbarWidth: "none",
};

export default function DeleteUserModal({
  heading = "User",
  open,
  onClose,
  user,
  onConfirm,
}) {
  const handleDelete = async () => {
    try {
      await onConfirm();   
      
      onClose();          
    } catch (error) {
      console.error("Delete failed:", error);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      BackdropProps={{
        style: { backgroundColor: "rgba(0, 0, 0, 0.2)" },
      }}
    >
      <Box sx={style}>
        <h4>Delete {heading}?</h4>

        <p className="mt-4">
          This will permanently delete{" "}
          <b>
            {user?.fname} {user?.lname}
          </b>
        </p>

        <Box className="d-flex justify-content-end gap-2">
          <Button
            variant="text"
            onClick={onClose}
            sx={{ color: "black", textTransform: "none" }}
          >
            Cancel
          </Button>

          <Button
            variant="contained"
            onClick={handleDelete}
            sx={{
              borderRadius: "100px",
              textTransform: "none",
            }}
          >
            Delete
          </Button>
        </Box>
      </Box>
    </Modal>
  );
}