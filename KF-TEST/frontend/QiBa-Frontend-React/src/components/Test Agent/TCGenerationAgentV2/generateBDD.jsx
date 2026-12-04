// components/DeleteConfirmationModal.jsx
import React, { useState, useRef } from 'react';
import { Modal, Box, Button, Stack, Backdrop, Typography, useTheme, Chip, IconButton } from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import CloseIcon from "@mui/icons-material/Close";

const style = {

  position: 'absolute',
  top: '50%',
  left: '50%',
  transform: 'translate(-50%, -50%)',
  width: 600,
  bgcolor: 'background.paper',
  borderRadius: 2,
  boxShadow: 24,
  p: 2,
  outline: 'none',
  overflowY: 'auto',
};




const generateBDD = ({ open, onConfirm, onClose, moveBack, maxFiles = 10 }) => {

  const [isDragging, setIsDragging] = useState(false);
  const theme = useTheme();
  const fileInputRef = useRef(null);
  const [files, setFiles] = useState([]);
  const resetErrors = () => setErrorMsg('');
  const [errorMsg, setErrorMsg] = useState('');
  const ACCEPTED_TYPES = ['image/png', 'image/jpeg'];

  const validateAndAddFiles = React.useCallback(
    (incoming) => {
      resetErrors();

      const existingCount = files.length;
      const incomingValid = [];
      const invalidTypeNames = [];

      for (const f of incoming) {
        if (!ACCEPTED_TYPES.includes(f.type)) {
          invalidTypeNames.push(f.name);
        } else {
          incomingValid.push(f);
        }
      }

      if (invalidTypeNames.length > 0) {
        setErrorMsg(
          `Unsupported file types: ${invalidTypeNames.join(', ')}. Supported formats: PNG, JPG.`
        );
      }

      if (existingCount + incomingValid.length > maxFiles) {
        setErrorMsg(
          `You can upload up to ${maxFiles} files. Please remove some files to continue.`
        );
        // Only add up to capacity
        const capacityLeft = Math.max(0, maxFiles - existingCount);
        const sliced = incomingValid.slice(0, capacityLeft);
        if (sliced.length > 0) {
          setFiles((prev) => [...prev, ...sliced]);
        }
        return;
      }

      if (incomingValid.length > 0) {
        setFiles((prev) => [...prev, ...incomingValid]);
      }
    },
    [files, maxFiles]
  );



  const handleFileInputChange = (e) => {
    const list = e.target.files;
    if (!list) return;
    const incoming = Array.from(list);
    validateAndAddFiles(incoming);
    // Reset the input so the same file can be re-selected if needed
    e.target.value = '';
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    const dt = e.dataTransfer;
    if (!dt.files || dt.files.length === 0) return;
    const incoming = Array.from(dt.files);
    validateAndAddFiles(incoming);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleClickPlus = () => {
    fileInputRef.current?.click();
  };

  const removeFile = (fileIndex) => {
    resetErrors();
    setFiles((prev) => prev.filter((_, idx) => idx !== fileIndex));
  };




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
        <div className='sub-title'>Add additional context (optional)</div>
        <IconButton
          onClick={() => {
            setFiles([])
            moveBack()
          }}
          sx={{
            position: "absolute",
            top: 8,
            right: 8,
          }}
        >
          <CloseIcon />
        </IconButton>


        {/* Optional AI-flavored hint */}
        <Stack direction="row" spacing={1} alignItems="flex-start">
          <InfoOutlinedIcon fontSize="small" color="info" sx={{ mt: '1px' }} />
          <Typography variant="caption" color="text.secondary" sx={{ fontStyle: 'italic' }}>
            The more context you provide, the more precise and meaningful the generated tests will
            be.
          </Typography>
        </Stack>

        {/* Upload area */}
        <Box
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onClick={(e) => {
            // Optional: clicking anywhere triggers file input
            // If you prefer only the "+" circle, remove this
            if (e.target instanceof HTMLElement && e.target.dataset?.plus !== 'true') {
              fileInputRef.current?.click();
            }
          }}
          role="button"
          aria-label="Drag & drop files here or click plus to upload"
          sx={{
            borderRadius: 2,
            border: '1px dashed',
            borderColor: isDragging ? theme.palette.primary.main : theme.palette.divider,
            bgcolor: isDragging ? theme.palette.action.hover : 'background.paper',
            p: 2,
            textAlign: 'center',
            cursor: 'pointer',
            transition: 'background-color 120ms ease, border-color 120ms ease',
            mb: 1.5,
            mt: 1.5,
          }}
        >
          <Stack spacing={1} alignItems="center" justifyContent="center">
            <Box
              data-plus="true"
              onClick={handleClickPlus}
              sx={{
                width: 56,
                height: 56,
                borderRadius: '50%',
                border: `1px solid ${theme.palette.divider}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                bgcolor: 'background.default',
                '&:hover': {
                  borderColor: theme.palette.primary.main,
                  bgcolor: theme.palette.action.hover,
                },
              }}
            >
              <AddRoundedIcon color="primary" fontSize="large" />
            </Box>

            {/* Upload area text (inside the “+” drop zone) */}
            <Typography variant="body2" color="text.primary">
              Drag &amp; drop files here or click “+” to upload
            </Typography>

            {/* Explanatory paragraph */}
            <Typography variant="body2" color="text.secondary">
              Upto {maxFiles} files are allowed.
              <br />
              Supported formats: png, jpeg
            </Typography>
          </Stack>

          {/* Hidden input for file upload */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg"
            multiple
            style={{ display: 'none' }}
            onChange={handleFileInputChange}
          />
        </Box>

        {/* Helper / subtext (small, muted) */}





        {/* Error message, if any */}
        {errorMsg && (
          <Typography variant="caption" color="error" sx={{ mt: 1, display: 'block' }}>
            {errorMsg}
          </Typography>
        )}

        {
        /* Selected files preview/list */}
        {files.length > 0 && (
          <Stack direction="row" flexWrap="wrap" sx={{
            gap: 1,
          }}>
            {files.map((file, idx) => (
              <Chip
                key={`${file.name}-${idx}`}
                label={file.name}
                onDelete={() => removeFile(idx)}
                deleteIcon={<DeleteOutlineRoundedIcon />}
                variant="outlined"
                sx={{ maxWidth: '100%' }}
              />
            ))}
          </Stack>
        )}




        <Stack className='d-flex justify-content-center mt-3' spacing={2} direction="row">
          <Button variant="contained" disabled={files.length == 0} onClick={() => { onConfirm(files) }} >Continue with generation</Button>
          <Button variant="text" onClick={() => onClose()}>Skip and continue</Button>
        </Stack>
      </Box>
    </Modal>
  );
};

export default generateBDD;
