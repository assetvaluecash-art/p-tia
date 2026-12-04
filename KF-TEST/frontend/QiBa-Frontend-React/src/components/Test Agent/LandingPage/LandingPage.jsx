import React, { useRef, useEffect, useState } from "react";
import { Box, Paper, Tooltip, Typography } from "@mui/material";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import ExpandLessIcon from "@mui/icons-material/ExpandLess";
import { ReactSVG } from "react-svg";


import KeyboardArrowRightIcon from '@mui/icons-material/KeyboardArrowRight';
import KeyboardArrowLeftIcon from '@mui/icons-material/KeyboardArrowLeft';

const LandingPage = ({ steps, headline, desc }) => {


    const containerRef = useRef(null);
    const [path, setPath] = useState("");
    const [bottomOffset, setBottomOffset] = useState(0);
    const [expandedId, setExpandedId] = useState(null);




    const PADDING = 8;

    const buildPath = () => {
        if (!containerRef.current) return;

        const cards = containerRef.current.querySelectorAll(".flow-card");
        if (cards.length !== 9) return;

        const parentRect = containerRef.current.getBoundingClientRect();
        const R = 24;

        const rightCenter = (el) => {
            const r = el.getBoundingClientRect();
            return {
                x: r.right - parentRect.left - PADDING,
                y: r.top + r.height / 2 - parentRect.top - PADDING,
            };
        };

        const leftCenter = (el) => {
            const r = el.getBoundingClientRect();
            return {
                x: r.left - parentRect.left - PADDING,
                y: r.top + r.height / 2 - parentRect.top - PADDING,
            };
        };

        const cardsArr = [...cards];
        const top = cardsArr.slice(0, 4);
        const bottom = cardsArr.slice(4);

        const t = top.map(rightCenter);
        const bStart = rightCenter(bottom[0]);
        const bRest = bottom.slice(1).map(leftCenter);

        const maxRight = parentRect.width - 40;
        const midX = Math.min(t[3].x + parentRect.width * 0.08, maxRight);


        let d = `
            M ${t[0].x} ${t[0].y}
            H ${t[1].x}
            H ${t[2].x}
            H ${t[3].x}
            H ${midX - R}
            Q ${midX} ${t[3].y} ${midX} ${t[3].y + R}
            V ${bStart.y - R}
            Q ${midX} ${bStart.y} ${midX - R} ${bStart.y}
            H ${bStart.x}
        `;

        bRest.forEach((pt) => {
            d += `
                H ${pt.x + R}
                Q ${pt.x} ${pt.y} ${pt.x} ${pt.y}
            `;
        });

        setPath(d);
    };

    useEffect(() => {
        const rebuild = () => {
            if (!containerRef.current) return;

            const width = containerRef.current.offsetWidth;

            const offset = Math.min(width * 0.05, 48);
            setBottomOffset(offset);


            requestAnimationFrame(buildPath);
        };

        rebuild();
        window.addEventListener("resize", rebuild);
        return () => window.removeEventListener("resize", rebuild);
    }, []);

    useEffect(() => {
        const handleOutsideClick = (e) => {
            if (
                expandedId !== null &&
                containerRef.current &&
                !containerRef.current.contains(e.target)
            ) {
                setExpandedId(null);
            }
        };

        document.addEventListener("mousedown", handleOutsideClick);
        return () => document.removeEventListener("mousedown", handleOutsideClick);
    }, [expandedId]);



    return (
        <Box sx={{ pt: 4, mr: 4, pl: 2 }}>
            {expandedId && (
                <Box
                    onClick={() => setExpandedId(null)}
                    sx={{
                        position: "absolute",
                        inset: 0,
                        zIndex: 10,

                        /* 🔥 Visual effect */
                        // backdropFilter: "blur(1.5px)",
                        backgroundColor: "rgba(0, 0, 0, 0.4)",

                        transition: "all 0.25s ease",
                    }}
                />
            )}
            <Typography variant="h4" align="center" fontWeight={800}>
                {headline}
            </Typography>

            <Typography align="center" color="text.secondary" mt={1} mb={4}>
                {desc}
            </Typography>

            <Box
                ref={containerRef}
                sx={{
                    position: "relative",
                    p: 6,
                    marginTop: "-5%",

                }}
            >



                <svg
                    style={{
                        position: "absolute",
                        top: PADDING,
                        left: PADDING,
                        width: `calc(100% - ${PADDING * 2}px)`,
                        height: `calc(100% - ${PADDING * 2}px)`,
                        zIndex: 0,
                        overflow: "visible",
                        pointerEvents: "none",
                    }}
                >
                    <defs>
                        <linearGradient
                            id="flowGradient"
                            gradientUnits="userSpaceOnUse"
                            x1="0"
                            y1="0"
                            x2="1000"
                            y2="0"
                        >
                            <stop offset="0%" stopColor="rgba(192, 42, 127, 1)" />
                            <stop offset="100%" stopColor="rgba(192, 42, 127, 1)" />
                        </linearGradient>
                    </defs>
                    <path
                        d={path}
                        fill="none"
                        stroke="rgba(20, 86, 183, 1)"
                        strokeWidth="2"
                        strokeLinecap="round"
                    />
                    <path
                        d={path}
                        fill="none"
                        stroke="url(#flowGradient)"
                        strokeWidth="2"
                        strokeLinecap="round"
                        pathLength={1000}
                        strokeDasharray="120 880"
                    >
                        <animate
                            attributeName="stroke-dashoffset"
                            from="0"
                            to="-1000"
                            dur="4s"
                            repeatCount="indefinite"
                        />
                    </path>
                </svg>

                <Box sx={{ display: "flex", justifyContent: "center", gap: 4 }}>
                    {steps.slice(0, 4).map((step) => (
                        <FlowCard
                            key={step.id}
                            step={step}
                            expandedId={expandedId}
                            setExpandedId={setExpandedId}
                        />
                    ))}

                </Box>

                <Box
                    sx={{
                        display: "flex",
                        justifyContent: "center",
                        mt: 8,
                    }}
                >

                    <Box sx={{ width: bottomOffset }} />

                    <Box
                        sx={{
                            display: "flex",
                            gap: 3,
                            flexDirection: "row-reverse",
                        }}
                    >
                        {steps.slice(4).map((step) => (
                            <FlowCard
                                key={step.id}
                                step={step}
                                isBottom
                                expandedId={expandedId}
                                setExpandedId={setExpandedId}
                            />
                        ))}

                    </Box>
                </Box>


            </Box>
        </Box>
    );
};

const FlowCard = ({ step, isBottom, expandedId, setExpandedId }) => {
    const titleRef = useRef(null);
    const cardRef = useRef(null);
    const [isTruncated, setIsTruncated] = useState(false);
    const checkTruncation = () => {
        const el = titleRef.current;
        if (!el) return;

        const isClamped =
            el.scrollHeight > el.clientHeight ||
            el.scrollWidth > el.clientWidth;

        setIsTruncated(isClamped);
    };


    useEffect(() => {
        checkTruncation();


        const resizeObserver = new ResizeObserver(() => {
            requestAnimationFrame(checkTruncation);
        });

        if (cardRef.current) {
            resizeObserver.observe(cardRef.current);
        }


        window.addEventListener("resize", checkTruncation);

        return () => {
            resizeObserver.disconnect();
            window.removeEventListener("resize", checkTruncation);
        };
    }, [step.title]);



    const expanded = expandedId === step.id;

    return (
        <Box
            onClick={(e) => e.stopPropagation()}
            className="flow-card"
            sx={{
                width: !isBottom ? "14vw" : "15vw",
                position: "relative",
                zIndex: expanded ? 20 : 2,
            }}
        >
            {(Number(step.id) !== 4 && Number(step.id) !== 5) && (
                <Box
                    sx={{
                        position: "absolute",
                        right: Number(step.id) > 4 ? -12 : -38,
                        top: "50%",
                        transform: "translateY(-50%)",
                        fontSize: 11,
                        fontWeight: 700,
                        color: "rgba(20, 86, 183, 0.4)",
                        pointerEvents: "none",
                    }}
                >
                    {Number(step.id) > 4 ? (
                        <KeyboardArrowLeftIcon />
                    ) : (
                        <KeyboardArrowRightIcon />
                    )}
                </Box>
            )}

            <Paper
                sx={{
                    height: 90,
                    px: 2,
                    py: 2,
                    borderRadius: 2,
                    background: "linear-gradient(to top, #eef3fd, #f9f3fb)",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                    position: "relative",
                    border: "1.5px solid rgba(255, 255, 255, 1)",
                    boxShadow: "0px 2px 8px 0px rgba(154, 174, 209, 0.27)",
                }}
            >
                <Box
                    sx={{


                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: 0.5,
                        height: "100%",
                    }}
                >
                    <ReactSVG
                        src={step.icon}
                        beforeInjection={(svg) => {
                            svg.setAttribute("width", "22");
                            svg.setAttribute("height", "22");
                        }}
                    />

                    <Box
                        sx={{
                            height: "2.5em",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            width: "100%",
                            cursor: "default",
                        }}
                    >
                        <Tooltip
                            title={isTruncated ? step.title : ""}
                            arrow
                            disableHoverListener={!isTruncated}
                            disableFocusListener={!isTruncated}
                            disableTouchListener={!isTruncated}
                        >
                            <Typography
                                ref={titleRef}
                                fontWeight={600}
                                textAlign="center"
                                sx={{
                                    display: "-webkit-box",
                                    WebkitLineClamp: 2,
                                    WebkitBoxOrient: "vertical",
                                    overflow: "hidden",
                                    textOverflow: "ellipsis",
                                    lineHeight: "1.25em",
                                }}
                            >
                                {step.title}
                            </Typography>
                        </Tooltip>

                    </Box>

                    <Box sx={{ height: '25%' }}></Box>



                </Box>
                <Box
                    sx={{
                        color: "rgba(0,0,0,0.6)",
                        cursor: "pointer",
                        lineHeight: 1,

                        position: 'absolute',
                        bottom: 5
                    }}
                    onClick={() => setExpandedId(step.id)}
                >
                    <ExpandMoreIcon />
                </Box>

            </Paper>

            {expanded && (
                <Paper
                    sx={{
                        position: "absolute",
                        top: 0,
                        left: 0,
                        width: "100%",
                        zIndex: 30,
                        borderRadius: 2,
                        background: "linear-gradient(to top, #eef3fd, #f9f3fb)",
                        boxShadow: "0px 2px 8px 0px rgba(154, 174, 209, 0.27)",
                        border: "1.5px solid rgba(255, 255, 255, 1)",

                        maxHeight: 260,
                        display: "flex",
                        flexDirection: "column",
                    }}
                >

                    <Box sx={{ pt: 2, px: 2, flexShrink: 0 }}>
                        <Box sx={{ mb: 0.5, textAlign: "center" }}>
                            <ReactSVG
                                src={step.icon}
                                beforeInjection={(svg) => {
                                    svg.setAttribute("width", "22");
                                    svg.setAttribute("height", "22");
                                }}
                            />
                        </Box>

                        <Typography fontWeight={600} textAlign="center" mb={1}>
                            {step.title}
                        </Typography>
                    </Box>

                    <Box sx={{ borderTop: "1px solid rgba(0,0,0,0.15)" }} />


                    <Box
                        sx={{
                            px: 2.75,
                            py: 1.5,
                            overflowY: "auto",
                            flexGrow: 1,
                        }}
                    >
                        <Typography variant="body2" fontWeight={600}>
                            Functionality:
                        </Typography>
                        <Typography variant="body2" color="rgba(0,0,0,0.65)" mt={0.25}>
                            {step.functionality}
                        </Typography>

                        <Typography variant="body2" fontWeight={600} mt={1}>
                            Under the hood:
                        </Typography>
                        <Typography variant="body2" color="rgba(0,0,0,0.65)" mt={0.25}>
                            {step.underTheHood}
                        </Typography>
                    </Box>


                    <Box
                        sx={{
                            pb: 1,
                            textAlign: "center",
                            flexShrink: 0,
                            cursor: "pointer",
                            color: "rgba(0,0,0,0.6)",
                        }}
                        onClick={() => setExpandedId(null)}
                    >
                        <ExpandLessIcon />
                    </Box>
                </Paper>
            )}

        </Box>
    );
};


export default LandingPage;
