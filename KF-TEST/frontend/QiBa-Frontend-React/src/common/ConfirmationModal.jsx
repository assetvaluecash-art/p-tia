// components/DeleteConfirmationModal.jsx
import React from 'react';
import { Modal, Box, Button, Stack, Backdrop, Typography, IconButton } from '@mui/material';
import CloseIcon from "@mui/icons-material/Close";

const style = {

  position: 'absolute',
  top: '50%',
  left: '50%',
  transform: 'translate(-50%, -50%)',
  width: 400,
  bgcolor: 'background.paper',
  borderRadius: 2,
  boxShadow: 24,
  p: 2,
  outline: 'none',
  overflowY: 'auto',
};

const ConfirmationModal = ({ open, onConfirm, message, title, successButton, closeButton, moveBack }) => {
  return (
    <Modal
      aria-labelledby="transition-modal-title"
      aria-describedby="transition-modal-description"
      open={open}
      closeAfterTransition
      slots={{ backdrop: Backdrop }}
      slotProps={{
        backdrop: {
          timeout: 500,
        },
      }}
    >
      <Box sx={style}>
        <IconButton
          onClick={() => moveBack()}
          sx={{
            position: "absolute",
            top: 8,
            right: 8,
          }}
        >
          <CloseIcon />
        </IconButton>
        <div className='sub-title'>{title}</div>
        <Typography className='mb-2' dangerouslySetInnerHTML={{ __html: message }}></Typography>
        <Stack className='d-flex justify-content-center mt-3' spacing={2} direction="row">
          <Button variant="contained" onClick={() => onConfirm('yes')} >{successButton}</Button>
          <Button variant="text" onClick={() => onConfirm('no')}>{closeButton}</Button>
        </Stack>
      </Box>
    </Modal>
  );
};

export default ConfirmationModal;
