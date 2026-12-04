import React, { useEffect, useState } from 'react';
import { Box, IconButton, TextField, Typography } from '@mui/material';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';

const CustomPagination = ({ totalPages = 1, page = 1, setPage }) => {
    const [inputValue, setInputValue] = useState(page.toString());

    useEffect(() => {
        // Keep inputValue in sync with external page changes
        setInputValue(page.toString());
    }, [page]);

    const handleInputChange = (event) => {
        setInputValue(event.target.value);
    };

    const handleInputBlur = () => {
        const value = Number(inputValue);
        if (!isNaN(value) && value >= 1 && value <= totalPages) {
            setPage(value);
        } else {

            setInputValue(page.toString());
        }
    };

    const handlePrev = () => {
        if (page > 1) setPage(page - 1);
    };

    const handleNext = () => {
        if (page < totalPages) setPage(page + 1);
    };

    return (
        <Box
            display="flex"
            alignItems="center"
            gap={1}
            sx={{
                fontSize: '0.975rem',
                fontFamily: "'DM Sans', system-ui, sans-serif !important",
                "& *": { fontFamily: "'DM Sans', system-ui, sans-serif !important" },
            }}
        >
            <Typography sx={{ fontSize: '0.975rem' }}>Page</Typography>
            <TextField
                size="small"
                value={inputValue}
                onChange={handleInputChange}
                onBlur={handleInputBlur}
                sx={{
                    "& .MuiInputBase-root": {
                        fontSize: '0.975rem',
                        borderRadius: '0.475rem',
                    },
                    "& .MuiInputBase-input": {
                        textAlign: 'center',
                        width: '2rem',
                        py: 0.5,
                    },
                }}
            />
            <Typography sx={{ fontSize: '0.975rem' }}>of {totalPages}</Typography>
            <IconButton onClick={handlePrev} disabled={page === 1} size="small">
                <ChevronLeftIcon sx={{ fontSize: '1.225rem' }} />
            </IconButton>
            <IconButton onClick={handleNext} disabled={page === totalPages} size="small">
                <ChevronRightIcon sx={{ fontSize: '1.225rem' }} />
            </IconButton>
        </Box>
    );
};

export default CustomPagination;
