import Box from '@mui/material/Box';
import { ThemeProvider } from '@mui/material/styles';
import AnimatedDots from '../AnimatedDots';

export default function StatusDiagram({
    flowChart = [
        { heading: 'Story Evaluation', status: 'Pending' },
        { heading: 'Story Upliftment', status: 'Pending' },
        { heading: 'Test Ideas Generation', status: 'Pending' },
        { heading: 'BDD Scenarios & Test Case Generation', status: 'Pending' },
    ],
    generateBDD = true
}) {

    let failureEncountered = false;

    const getBorderColor = (status) => {
        if (status.toLowerCase() === "failed") {
            failureEncountered = true;
        }
        const normalizedStatus = status.toLowerCase() || '';
        if (normalizedStatus === "pending") return "#595959";
        if (normalizedStatus === "processing") return "rgb(255, 191, 0)";
        if (normalizedStatus === "expert co-authoring") return "#80c055ff";
        if (normalizedStatus === "completed") return "rgba(17, 84, 182, 0.596)";
        if (normalizedStatus === "failed") return "red";
        if (normalizedStatus === "skipped") return "#e6e6e6";
        return "rgba(255, 255, 255, 1)";
    };

    return (
        <ThemeProvider theme={{}}>
            <Box
                sx={{
                    margin: '0 auto',
                    display: 'flex',
                    justifyContent: 'center',
                    alignItems: 'center'
                }}
            >
                {flowChart.map((data, index) => (
                    <Box key={index} sx={{ display: 'flex', alignItems: 'center' }}>
                        <Box
                            sx={{
                                position: 'relative',
                                height: '5.5rem',
                                width: '200px',
                                padding: '6px 6px',
                                borderRadius: '12px',
                                border: data.status == 'Processing' ? '' : `1.5px solid ${getBorderColor(data.status)}`,
                                boxShadow: '0px 2px 8px 0px rgba(154, 174, 209, 0.27)',
                                background: failureEncountered || data.status.toLowerCase() == "skipped"
                                    ? '#e6e6e6'
                                    : 'linear-gradient(to top, rgba(238, 243, 253, 1), rgba(249, 243, 251, 1))',
                                display: 'flex',
                                flexDirection: 'column',
                                justifyContent: 'center',
                                alignItems: 'center',
                                textAlign: 'center',
                                overflow: 'hidden',
                            }}
                        >

                            {data.status === 'Processing' && (
                                <svg
                                    width="100%"
                                    height="100%"
                                    style={{
                                        position: 'absolute',
                                        inset: 0,
                                        pointerEvents: 'none',
                                    }}
                                >
                                    <defs>
                                        <linearGradient
                                            id={`gradient-${index}`}
                                            x1="0%"
                                            y1="0%"
                                            x2="100%"
                                            y2="0%"
                                            gradientUnits="userSpaceOnUse"
                                        >
                                            <stop offset="0%" stopColor="#3B82F6" />
                                            <stop offset="25%" stopColor="#9333EA" />
                                            <stop offset="50%" stopColor="#F59E0B" />
                                            <stop offset="75%" stopColor="#46e71e" />
                                            <stop offset="100%" stopColor="#3B82F6" />

                                            <animateTransform
                                                attributeName="gradientTransform"
                                                type="rotate"
                                                from="0 100 28"
                                                to="360 100 28"
                                                dur="1.4s"
                                                repeatCount="indefinite"
                                            />
                                        </linearGradient>
                                    </defs>

                                    <rect
                                        x="1"
                                        y="1"
                                        width="calc(100% - 2px)"
                                        height="calc(100% - 2px)"
                                        rx="12"
                                        ry="12"
                                        fill="none"
                                        stroke={`url(#gradient-${index})`}
                                        strokeWidth="2"
                                    />
                                </svg>
                            )}

                            <Box sx={{ fontWeight: 600 }}>
                                {data.heading}
                            </Box>


                            <Box>
                                <div style={{ textAlign: 'center' }}>
                                    {data.status}
                                    {data.status === 'Processing' && (
                                        <div
                                            style={{
                                                display: 'inline-block',
                                                width: '0.5rem',
                                            }}
                                        >
                                            <AnimatedDots interval={500} />
                                        </div>
                                    )}
                                </div>
                            </Box>
                        </Box>

                        {index < flowChart.length - 1 && (
                            <svg
                                width="28"
                                height="2"
                                viewBox="0 0 28 2"
                                style={{ display: 'block' }}
                            >
                                <line
                                    x1="0"
                                    y1="1"
                                    x2="28"
                                    y2="1"
                                    stroke="#9AAED1"
                                    strokeWidth="2"
                                />
                            </svg>
                        )}
                    </Box>
                ))}
            </Box>
        </ThemeProvider>
    );
}
