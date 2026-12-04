import React from 'react';
import { Box, Typography } from '@mui/material';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';

export default function Restricted() {
    return (
        <Box
            sx={{
                height: '100vh',
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: '#F9FAFB',
            }}
        >
            <Box
                sx={{
                    textAlign: 'center',
                    padding: '60px 70px',
                    borderRadius: '16px',
                    backgroundColor: '#FFFFFF',
                    boxShadow: '0px 8px 24px rgba(0,0,0,0.08)',
                    maxWidth: '89%',
                    width: '100%',
                }}
            >
                {/* Icon */}
                <Box
                    sx={{
                        display: 'flex',
                        justifyContent: 'center',
                        marginBottom: '16px',
                    }}
                >
                    <LockOutlinedIcon
                        sx={{
                            fontSize: '68px',
                            color: '#EF4444',
                            backgroundColor: '#FEE2E2',
                            borderRadius: '50%',
                            padding: '10px',
                        }}
                    />
                </Box>

                <Typography
                    variant="h5"
                    sx={{
                        fontWeight: 600,
                        color: '#111827',
                        marginBottom: '12px',
                    }}
                >
                    Access Restricted
                </Typography>

                {/* Message */}
                <Typography
                    variant="body2"
                    sx={{
                        color: '#6B7280',
                        lineHeight: 2.8,
                        fontSize: '20px'
                    }}
                >
                    You do not have permission to view any menu options.
                    Kindly contact your administrator for further assistance.
                </Typography>
            </Box>
        </Box>
    );
}