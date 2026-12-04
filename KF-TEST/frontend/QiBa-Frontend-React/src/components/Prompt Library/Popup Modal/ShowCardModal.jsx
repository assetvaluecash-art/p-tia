import React from 'react';
import { Modal, Box, Typography, IconButton } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';

const style = {
    position: 'absolute',
    top: '50%',
    left: '50%',
    transform: 'translate(-50%, -50%)',
    width: '37.5rem',
    maxHeight: '80vh',
    bgcolor: 'background.paper',
    boxShadow: 24,
    p: 3,
    overflowY: 'auto',
    paddingTop: '0 !important',

    '&::-webkit-scrollbar': {
        display: 'none',
    },

    scrollbarWidth: 'none',

    borderRadius: '0.725rem',
    outline: 'none',
    border: 'none',
    fontSize: '0.975rem',
    fontFamily: "'DM Sans', system-ui, sans-serif !important",
    '& *': { fontFamily: "'DM Sans', system-ui, sans-serif !important" },
};


export default function ShowCardModal({ open, onClose, title, desc }) {
    return (
        <Modal open={open} onClose={onClose} aria-labelledby="modal-title">
            <Box sx={style}>

                <Box
                    position="sticky"
                    top={1}
                    bgcolor="background.paper"
                    zIndex={10}
                    mb={2}
                    pt={1}
                    pb={1}
                >
                    <Typography
                        id="modal-title"
                        component="h2"
                        textAlign="left"
                        sx={{ fontSize: '1rem', fontWeight: 700, maxWidth: '60vw' }}
                    >
                        {title}
                    </Typography>
                    <IconButton
                        onClick={onClose}
                        size="small"
                        aria-label="close"
                        sx={{ position: 'absolute', top: 0, right: 0 }}
                    >
                        <CloseIcon sx={{ fontSize: '1.225rem' }} />
                    </IconButton>
                </Box>





                <Typography variant="body1" mb={2} whiteSpace="pre-wrap" sx={{ fontSize: '0.9125rem' }}>
                    {desc}
                </Typography>


            </Box>
        </Modal>



    );
}
