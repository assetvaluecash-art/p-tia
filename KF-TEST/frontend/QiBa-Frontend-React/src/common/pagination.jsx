import React from 'react';
import { Select, MenuItem, IconButton, TextField } from '@mui/material';
import ArrowBackIosNewIcon from '@mui/icons-material/ArrowBackIosNew';
import ArrowForwardIosIcon from '@mui/icons-material/ArrowForwardIos';

export default function CustomPagination({
  count = 346, // total entries
  page,
  rowsPerPage,
  onPageChange,
  onRowsPerPageChange
}) {
  const totalPages = Math.ceil(count / rowsPerPage);
  const startIndex = page * rowsPerPage + 1;
  const endIndex = Math.min((page + 1) * rowsPerPage, count);

  const handlePageInputChange = (e) => {
    let newPage = parseInt(e.target.value, 10) - 1;
    if (!isNaN(newPage) && newPage >= 0 && newPage < totalPages) {
      onPageChange(null, newPage);
    }
  };

  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 16px' }}>
      {/* Left Section */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        <span>Visible Results</span>
        <Select
          value={rowsPerPage}
          onChange={(e) => onRowsPerPageChange(e)}
          size="small"
        >
          {[10, 12, 25, 50].map((size) => (
            <MenuItem key={size} value={size}>{size}</MenuItem>
          ))}
        </Select>
        <span>
          Showing {startIndex} to {endIndex} of {count} entries
        </span>
      </div>

      {/* Right Section */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <span>Page</span>
        <TextField
          value={page + 1}
          onChange={handlePageInputChange}
          size="small"
          style={{ width: '50px', textAlign: 'center' }}
        />
        <span>of {totalPages}</span>
        <IconButton
          onClick={() => onPageChange(null, page - 1)}
          disabled={page === 0}
        >
          <ArrowBackIosNewIcon fontSize="small" />
        </IconButton>
        <IconButton
          onClick={() => onPageChange(null, page + 1)}
          disabled={page >= totalPages - 1}
        >
          <ArrowForwardIosIcon fontSize="small" />
        </IconButton>
      </div>
    </div>
  );
}