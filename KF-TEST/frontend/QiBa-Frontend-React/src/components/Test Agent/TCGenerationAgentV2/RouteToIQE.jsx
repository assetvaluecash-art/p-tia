import React, { useState } from 'react';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import {

    IconButton,

} from '@mui/material';

import KeyboardDoubleArrowRightIcon from '@mui/icons-material/KeyboardDoubleArrowRight';

export default function RouteToIQE({ name = "Proceed To Automation", variant = "button" }) {
    const [loading, setLoading] = useState(false);
    const BASE_URL = import.meta.env.VITE_PULSE;

    const routeToIqe = async () => {
        setLoading(true);
        try {
            const response = await fetch(
                `${BASE_URL}/api/v1/qibalogin`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                }
            );

            if (!response.ok) {
                throw new Error('API call failed');
            }

            const result = await response.json();

            if (result?.data) {
                const finalUrl = `${BASE_URL}${result.data}`;
                window.open(finalUrl, '_blank', 'noopener,noreferrer');
            } else {
                console.error('No data in response', result);
                const finalUrl = `${BASE_URL}`;
                window.open(finalUrl, '_blank', 'noopener,noreferrer');




            }
        } catch (error) {
            console.error('Error while routing to IQE:', error);


        } finally {
            setLoading(false);
        }
    };


    if (variant === "icon") {
        return (
            <IconButton
                aria-label={name}
                onClick={routeToIqe}
                disabled={loading}
            >
                {loading ? (
                    <CircularProgress size={18} />
                ) : (
                    <KeyboardDoubleArrowRightIcon />
                )}
            </IconButton>
        );
    }

    return (
        <div>
            <Button
                type="submit"

                variant="outlined"
                onClick={routeToIqe}
                disabled={loading}
                endIcon={
                    loading ? (
                        <CircularProgress size={18} sx={{ color: 'rgba(17, 84, 182, 1)' }} />
                    ) : (
                        <ChevronRightIcon sx={{ color: 'blue' }} />
                    )
                }
                sx={{
                    borderRadius: '22px !important',
                    borderColor: 'rgba(17, 84, 182, 1)',

                    '& .MuiSvgIcon-root': {
                        color: 'rgba(17, 84, 182, 1)',
                    },
                }}
            >
                {loading ? 'Loading...' : name}
            </Button>
        </div>
    );
}
