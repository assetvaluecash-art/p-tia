import React, { useState } from 'react'
import {
    Box,
    Typography,
    Chip, Stack, Link
} from '@mui/material';
export default function Notifications() {
    // const data = [
    //     {
    //         title: 'Using Chat for Customer Support',
    //         desc: 'How to implement effective chatbots for real-time support.',
    //         time: '2025-09-11 10:00',
    //         tags: 'Chat',
    //         isNew: true
    //     },
    //     {
    //         title: 'Building Prompts in Prompt Library',
    //         desc: 'Best practices for creating reusable prompt templates.',
    //         time: '2025-09-10 14:30',
    //         tags: 'Prompt Library',
    //         isNew: true
    //     },
    //     {
    //         title: 'Test Agent Automation',
    //         desc: 'Automating test cases using the Test Agent framework.',
    //         time: '2025-09-09 09:15',
    //         tags: 'Test Agent',
    //         isNew: false
    //     },
    //     {
    //         title: 'Knowledge & Training Modules',
    //         desc: 'Creating and managing effective training materials.',
    //         time: '2025-09-08 16:45',
    //         tags: 'Knowledge & Training',
    //         isNew: true
    //     },
    //     {
    //         title: 'QE Play Book Overview',
    //         desc: 'Guidelines and strategies from the QE Play Book.',
    //         time: '2025-09-07 11:00',
    //         tags: 'QE Play Book',
    //         isNew: false
    //     }, {
    //         title: 'Knowledge & Training Modules',
    //         desc: 'Creating and managing effective training materials.',
    //         time: '2025-09-08 16:45',
    //         tags: 'Knowledge & Training',
    //         isNew: true
    //     },
    //     {
    //         title: 'QE Play Book Overview',
    //         desc: 'Guidelines and strategies from the QE Play Book.',
    //         time: '2025-09-07 11:00',
    //         tags: 'QE Play Book',
    //         isNew: false
    //     },
    //     {
    //         title: 'Knowledge & Training Modules',
    //         desc: 'Creating and managing effective training materials.',
    //         time: '2025-09-08 16:45',
    //         tags: 'Knowledge & Training',
    //         isNew: true
    //     },
    //     {
    //         title: 'QE Play Book Overview',
    //         desc: 'Guidelines and strategies from the QE Play Book.',
    //         time: '2025-09-07 11:00',
    //         tags: 'QE Play Book',
    //         isNew: false
    //     },
    //     {
    //         title: 'Knowledge & Training Modules',
    //         desc: 'Creating and managing effective training materials.',
    //         time: '2025-09-08 16:45',
    //         tags: 'Knowledge & Training',
    //         isNew: true
    //     },
    //     {
    //         title: 'QE Play Book Overview',
    //         desc: 'Guidelines and strategies from the QE Play Book.',
    //         time: '2025-09-07 11:00',
    //         tags: 'QE Play Book',
    //         isNew: false
    //     }
    // ]
    const data = []

    const tools = ['All', 'Pulse Chat', 'Agentic Workflow', 'Agents', 'Presets', 'Observability', 'PlayBook', 'Knowledge Fabric']

    const [selectedTool, setSelectedTool] = useState('all')

    const handleChange = (value) => {
        setSelectedTool(value)
    }



    return (
        <Box
            sx={{

                alignItems: 'center',
                gap: 1.5,

                maxWidth: '84vw',
                width: '100%',

            }}
        >
            <Typography
                variant="h7"
                sx={{ fontWeight: 525, fontSize: 12, padding: '6px 12px', }}
            >
                Notifications
            </Typography>

            <Box
                sx={{
                    display: 'flex',
                    gap: 0.5,
                    flexWrap: 'wrap',
                    padding: '6px 12px',
                    marginTop: '0.5rem',
                }}
            >
                {tools.map((option) => (
                    <Chip
                        key={option}
                        label={option}
                        onClick={() => handleChange(option)}
                        variant={selectedTool.toLowerCase() === option.toLowerCase() ? 'filled' : 'outlined'}
                        color={selectedTool.toLowerCase() === option.toLowerCase() ? 'primary' : 'default'}
                        sx={{
                            borderRadius: '15px',
                            fontWeight: selectedTool === option.toLowerCase() ? 'bold' : 'normal',
                            cursor: 'pointer',
                            textTransform: 'none',
                            userSelect: 'none',
                            height: '24px',
                            '& .MuiChip-label': {
                                paddingLeft: '8px',
                                paddingRight: '8px',
                            },


                        }}
                    />
                ))}
            </Box>


            <Box
                sx={{
                    marginTop: '1.5rem',
                    borderBottom: '1px solid rgba(0, 0, 0, 0.1)',
                    maxHeight: '250px',
                    overflowY: 'auto',
                    "&::-webkit-scrollbar": { display: "none" },
                    msOverflowStyle: "none",
                    scrollbarWidth: "none",
                }}
            >
                {data && data.length > 0 ? <Stack spacing={0}>
                    {data.map(({ title, desc, time, isNew, tags }, index) => {
                        if (selectedTool == tags || selectedTool.toLowerCase() == 'all') {
                            return (
                                <Box
                                    key={index}
                                    sx={{
                                        display: 'flex',
                                        justifyContent: 'space-between',
                                        alignItems: 'flex-start',
                                        padding: '6px 12px',
                                        pb: 1,
                                        backgroundColor: isNew && '#E5F3FF',
                                        marginTop: '0 !important',
                                        marginRight: '0 !important',
                                    }}
                                >
                                    <Box sx={{ flex: 1 }}>
                                        <Typography
                                            variant="body2"
                                            fontWeight={600}
                                            fontSize={10.5}
                                            mt={0.5}
                                            sx={{ textDecoration: 'underline' }}
                                        >
                                            {title}
                                        </Typography>
                                        <Typography
                                            variant="body2"
                                            fontWeight={400}
                                            fontSize={10.5}
                                            color="text.secondary"
                                        >
                                            {desc}
                                        </Typography>
                                    </Box>
                                    <Typography
                                        variant="body2"
                                        color="text.secondary"
                                        sx={{ whiteSpace: 'nowrap', fontSize: '0.875rem' }}
                                    >
                                        {time}
                                    </Typography>
                                </Box>
                            )
                        }
                        else
                            return null
                    })}

                </Stack> :
                    <Typography
                        variant="body2"
                        fontWeight={600}
                        fontSize={10.5}
                        mt={0.5}
                        sx={{ textAlign: 'center' }}

                    >
                        No New Notifications
                    </Typography>

                }
            </Box>



            {data && data.length > 0 && <Box sx={{
                display: 'flex',
                justifyContent: 'end',
                alignItems: 'end',
                gap: 1.5,

                maxWidth: '84vw',
                width: '100%',
            }}>
                <Typography
                    variant="h7"
                    sx={{ fontWeight: 525, fontSize: 12, padding: '6px 12px', cursor: 'pointer' }}
                >
                    Clear Notification
                </Typography>
            </Box>}


        </Box >
    )
}
