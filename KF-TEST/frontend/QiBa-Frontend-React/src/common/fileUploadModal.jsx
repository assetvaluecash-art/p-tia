// components/AllFilesUploadModal.jsx
import React, { useState, useRef, useCallback } from 'react';
import {
  Modal,
  Box,
  Button,
  Stack,
  Backdrop,
  Typography,
  useTheme,
  Chip,
} from '@mui/material';

import { showAlert } from './AlertMessage';

import AddRoundedIcon from '@mui/icons-material/AddRounded';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';

const modalStyle = {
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

const AllFilesUploadModal = ({ open, onConfirm, onClose }) => {
  const theme = useTheme();
  const fileInputRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);
  const [files, setFiles] = useState([]);

  const ALLOWED_EXTENSIONS = [
    ".doc",
    ".docx",
    ".xls",
    ".xlsx",
    ".pdf",
    ".txt",
  ];

  const addFiles = useCallback((incoming) => {
    if (!incoming || incoming.length === 0) return;

    const validFiles = [];
    const invalidFiles = [];

    incoming.forEach((file) => {
      const extension = "." + file.name.split(".").pop().toLowerCase();

      if (ALLOWED_EXTENSIONS.includes(extension)) {
        validFiles.push(file);
      } else {
        invalidFiles.push(file.name);
      }
    });

    if (invalidFiles.length > 0) {
      showAlert(
        `These file types are not supported:\n${invalidFiles.join("\n")}`
      );
    }

    setFiles((prev) => [...prev, ...validFiles]);
  }, []);

  const handleFileInputChange = (e) => {
    const list = e.target.files;
    if (!list) return;
    addFiles(Array.from(list));
    // Allow re-selecting the same file(s)
    e.target.value = '';
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    const dt = e.dataTransfer;
    if (!dt?.files || dt.files.length === 0) return;
    addFiles(Array.from(dt.files));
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
    setFiles((prev) => prev.filter((_, idx) => idx !== fileIndex));
  };

  return (
    <Modal
      aria-labelledby="upload-any-files-title"
      open={open}
      closeAfterTransition
      slots={{ backdrop: Backdrop }}
      slotProps={{ backdrop: { timeout: 500 } }}
    >
      <Box sx={modalStyle}>
        <div className="sub-title">Upload files</div>

        {/* Upload area */}
        <Box
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onClick={(e) => {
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

            {/* Minimal label */}
            <Typography variant="body2" color="text.primary">
              Drag & drop files here or click “+” to upload <br />
              <Typography
                variant="caption"
                color="text.secondary"
              >
                Supported files:
                DOCX, XLSX, PDF, TXT
              </Typography>
            </Typography>

            {/* Hidden native input */}
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="
    .doc,.docx,
    .xls,.xlsx,
    .pdf,
    .txt"
              style={{ display: "none" }}
              onChange={handleFileInputChange}
            />
          </Stack>
        </Box>

        {/* Selected files preview/list */}
        {files.length > 0 && (
          <Stack direction="row" spacing={1} flexWrap="wrap" sx={{ mb: 1 }}>
            {files.map((file, idx) => (
              <Chip
                key={`${file.name}-${idx}`}
                label={file.name || `File ${idx + 1}`}
                onDelete={() => removeFile(idx)}
                deleteIcon={<DeleteOutlineRoundedIcon />}
                variant="outlined"
                sx={{ maxWidth: '100%' }}
              />
            ))}
          </Stack>
        )}

        <Stack className="d-flex justify-content-center mt-3" spacing={2} direction="row">
          <Button
            variant="contained"
            disabled={files.length === 0}
            onClick={() => { onConfirm(files), setFiles([]) }}
          >
            Upload
          </Button>
          <Button variant="text" onClick={() => { onClose(), setFiles([]) }}>
            Cancel
          </Button>
        </Stack>
      </Box>
    </Modal>
  );
};

export default AllFilesUploadModal;
