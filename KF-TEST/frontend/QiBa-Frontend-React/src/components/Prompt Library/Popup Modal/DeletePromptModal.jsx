import React from 'react';
import {
  Modal,
  Box,
  Button,

} from '@mui/material';
import { useDispatch } from 'react-redux';
import { deletePromptById, fetchPrompts } from '../promptsLibrarySlice';


const style = {
  position: 'absolute',
  top: '50%',
  left: '50%',
  transform: 'translate(-50%, -50%)',
  width: '28.125rem',
  maxHeight: '90vh',
  bgcolor: 'background.paper',
  borderRadius: '0.725rem',
  boxShadow: 24,
  p: 3,
  outline: 'none',
  overflowY: 'auto',
  fontSize: '0.975rem',
  fontFamily: "'DM Sans', system-ui, sans-serif !important",
  '& *': { fontFamily: "'DM Sans', system-ui, sans-serif !important" },
  '&::-webkit-scrollbar': {
    width: 0,
    height: 0,
  },
  scrollbarWidth: 'none',
};






export default function DeletePromptModal({ open, onClose, title, id }) {



  const dispatch = useDispatch();


  const handleDelete = () => {
    handleSubmit()
  }

  const handleSubmit = async () => {
    try {
      const resultAction = await dispatch(deletePromptById(id));

      if (deletePromptById.fulfilled.match(resultAction)) {
        dispatch(fetchPrompts())


      } else {

        console.error('Failed to delete prompt');
      }
    } catch (error) {
      console.error('Error during prompt deletion:', error);
    }
  };









  return (
    <Modal open={open} onClose={onClose} aria-labelledby="save-prompt-title" BackdropProps={{
      style: { backgroundColor: 'rgba(0, 0, 0, 0.2)' },
    }}>
      <Box sx={style} >
        <h4 style={{ fontSize: '1rem', fontWeight: 700, margin: 0 }}>Delete Preset?</h4>
        <p className='mt-4' style={{ fontSize: '0.9125rem' }}>This will permenantly delete <span className='fw-bold'>{title}</span></p>
        <Box className="d-flex justify-content-end gap-2">
          <Button
            variant="text"
            onClick={onClose}
            sx={{ color: 'black', textTransform: 'none', fontSize: '0.975rem' }}
          >
            Cancel
          </Button>

          <Button
            variant="contained"
            color="primary"
            onClick={handleDelete}
            sx={{
              borderRadius: '0.85rem',
              textTransform: 'none',
              fontSize: '0.975rem',
            }}
          >
            Delete
          </Button>


        </Box>
      </Box>
    </Modal>
  );
}
