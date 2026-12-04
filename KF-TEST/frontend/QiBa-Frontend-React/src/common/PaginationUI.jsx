import React, { useState } from 'react';
import { TextField, Box, Typography, Select, MenuItem } from '@mui/material';

const PaginationUI = ({ totalItems = 346 }) => {
  const [page, setPage] = useState(1);
  const [inputPage, setInputPage] = useState('1');
  const [rowsPerPage, setRowsPerPage] = useState(12);

  const pageCount = Math.ceil(totalItems / rowsPerPage);

  const handlePageInputChange = (event) => {
    const val = event.target.value;


    if (val === '' || /^[0-9\b]+$/.test(val)) {
      setInputPage(val);
    }
  };

  const handlePageInputBlur = () => {
    let num = Number(inputPage);

    if (num < 1) num = 1;
    else if (num > pageCount) num = pageCount;
    else if (isNaN(num)) num = 1;

    setPage(num);
    setInputPage(num.toString());
  };

  const handleRowsPerPageChange = (event) => {
    setRowsPerPage(parseInt(event.target.value, 10));
    setPage(1);
    setInputPage('1');
  };

  const from = (page - 1) * rowsPerPage + 1;
  const to = Math.min(page * rowsPerPage, totalItems);

  return (
    <Box display="flex" alignItems="center" justifyContent="space-between" p={2}>
      <Box display="flex" alignItems="center" gap={2}>
        <Typography>Visible Results</Typography>
        <Select value={rowsPerPage} onChange={handleRowsPerPageChange} size="small">
          {[12, 24, 48, 96].map((option) => (
            <MenuItem key={option} value={option}>{option}</MenuItem>
          ))}
        </Select>
        <Typography>{`Showing ${from} to ${to} of ${totalItems} entries`}</Typography>
      </Box>

      <Box display="flex" alignItems="center" gap={1}>
        <Typography>Page</Typography>
        <TextField
          value={inputPage}
          onChange={handlePageInputChange}
          onBlur={handlePageInputBlur}
          size="small"
          type="number"
          inputProps={{ min: 1, max: pageCount, style: { textAlign: 'center', width: 50 } }}
        />
        <Typography>{`of ${pageCount}`}</Typography>
      </Box>
    </Box>
  );
};

export default PaginationUI;
