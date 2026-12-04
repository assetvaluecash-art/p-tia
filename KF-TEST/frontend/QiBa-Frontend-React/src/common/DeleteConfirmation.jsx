// components/DeleteConfirmationModal.jsx
import React from 'react';
import { Modal, Box, Button, Stack, Backdrop, Typography } from '@mui/material';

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

const DeleteConfirmationModal = ({ open, onClose, onConfirm, message = "Are you sure you want to delete this item?", title = "Delete" }) => {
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
          <div className='sub-title'>{title}</div>
          <Typography className='mb-2' dangerouslySetInnerHTML={{ __html: message }}></Typography>
          <Stack className='float-end' spacing={2} direction="row">
            <Button variant="text" onClick={onClose}>Cancel</Button>
            <Button variant="contained" onClick={onConfirm} >Delete</Button>
          </Stack>
        </Box>
      </Modal>
  );
};

export default DeleteConfirmationModal;
