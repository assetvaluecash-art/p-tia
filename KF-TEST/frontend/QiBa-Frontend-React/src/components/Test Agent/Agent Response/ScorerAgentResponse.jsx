import React from "react";
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeSanitize from 'rehype-sanitize';
import { extractObservationData } from "./formatAgentResponse";
import Accordion from '@mui/material/Accordion';
import AccordionDetails from '@mui/material/AccordionDetails';
import AccordionSummary from '@mui/material/AccordionSummary';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import InvestTooltipContent from "./InvestTooltipContent";
import {
    Box,
    Tooltip,
    Typography,
    IconButton,

} from "@mui/material";

const ScorerAgentResponse = ({
    agent,
    msg,
    agentTitle,
    agentDescription,
    // labelMap = {},
}) => {
    const investRows = [
        {
            dim: "Independent",
            compliant:
                "The user story can be developed, tested, and delivered on its own without being tightly coupled to other stories or requiring their completion first.",
            gaps:
                "The story depends heavily on other stories, shared implementations, or sequencing assumptions, making it difficult to deliver independently.",
        },
        {
            dim: "Negotiable",
            compliant:
                "The story expresses intent and value rather than fixed implementation details, leaving room for discussion, refinement, and alternative solutions.",
            gaps:
                "The story is overly prescriptive or reads like a technical specification, limiting collaboration and adaptability.",
        },
        {
            dim: "Valuable",
            compliant:
                "The story clearly delivers value to a user, customer, or stakeholder, and that value is easy to understand and justify.",
            gaps:
                "The value is unclear, implicit, or framed only in technical terms without a clear beneficiary.",
        },
        {
            dim: "Estimable",
            compliant:
                "The team can reasonably size or estimate the story because the scope, intent, and constraints are sufficiently understood.",
            gaps:
                "The story is too vague, too large, or too complex to estimate without significant assumptions or additional information.",
        },
        {
            dim: "Small",
            compliant:
                "The story is small enough to be completed within a single iteration or sprint while still delivering meaningful value.",
            gaps:
                "The story is too broad or complex and would likely require splitting before it can be delivered effectively.",
            extraDetails:
                "Classifying a user story as small also requires insight into sprint velocity and team capacity. However, the provided score serves as an indicative assessment of the story.",
        },
        {
            dim: "Testable",
            compliant:
                "Clear acceptance criteria exist, allowing objective verification that the story is complete and works as intended.",
            gaps:
                "Success conditions are ambiguous, subjective, or missing, making it difficult to confirm when the story is done.",
        },
    ]

    const istqbRows = [
        {
            dim: "Score 1 — Ad hoc",
            desc: "The requirement is unclear or missing, with no usable structure, acceptance criteria, testability, or traceability."
        },
        {
            dim: "Score 2 — Emergent",
            desc: "The requirement has partial structure but remains ambiguous, with weak acceptance criteria and limited traceability or validation."
        },
        {
            dim: "Score 3 — Defined",
            desc: "The requirement is structured and understandable, but still contains ambiguity and lacks full measurability or traceability."
        },
        {
            dim: "Score 4 — Managed",
            desc: "The requirement is clear, specific, measurable, and testable, with strong consistency, traceability, and validation."
        },
        {
            dim: "Score 5 — Optimized",
            desc: "The requirement is fully clear, measurable, traceable, and validated, with no ambiguity or gaps."
        }

    ]
    if (agent !== "step1") return null;

    const hasHardStops = (msg?.hard_stops_detected?.length ?? 0) > 0;

    const [expanded, setExpanded] = React.useState(false);

    const handleChange = (panel) => (event, isExpanded) => {
        setExpanded(isExpanded ? panel : false);
    };

    return (
        <>



            <div className="intermediate-msgs  p-2 mb-1 intermediate-msg">
                Evaluating user story quality and recommending ISO/ISTQB® (Global) | ASTQB® (US) aligned standards

            </div>
            <div className="receiver p-2 mb-3">

                {!hasHardStops ? (
                    <>


                        <div className="title mb-2">User Story Title</div>
                        <p className="value mb-2">{agentTitle}</p>

                        <Accordion
                            sx={{
                                m: 0,
                                boxShadow: 'none',
                                '&:before': { display: 'none' },
                                '&.Mui-expanded': { m: 0 },
                            }}

                            expanded={expanded === 'panel1'} onChange={handleChange('panel1')}>
                            <AccordionSummary


                                sx={{
                                    px: 0,
                                    minHeight: 'unset',
                                    justifyContent: 'flex-start',
                                    '& .MuiAccordionSummary-content': {
                                        margin: 0,
                                        flexGrow: 0,
                                        alignItems: 'center',
                                        marginRight: '4px',
                                    },
                                    '& .MuiAccordionSummary-expandIconWrapper': {
                                        marginLeft: 0,
                                        marginTop: '-5px'
                                    },
                                    '&.Mui-expanded': { minHeight: 'unset' },
                                    '&.MuiAccordionSummary-content.Mui-expanded': {
                                        margin: 0
                                    }
                                }}


                                expandIcon={<ExpandMoreIcon />}
                                aria-controls="panel1bh-content"
                                id="panel1bh-header"
                            >
                                <div className="title mb-2">User Story Description</div>
                            </AccordionSummary>
                            <AccordionDetails sx={{ p: 0 }}>
                                <div className="value mb-2 markdown scorerDescription" style={{ whiteSpace: 'pre-wrap', color: '#444' }}>
                                    <ReactMarkdown
                                        remarkPlugins={[remarkGfm]}
                                        rehypePlugins={[rehypeSanitize]}>
                                        {agentDescription}
                                    </ReactMarkdown>
                                </div>
                            </AccordionDetails>
                        </Accordion>


                        {/* <div className="title mb-2">User Story Description</div>
                        <div className="value mb-2 markdown scorerDescription" style={{ whiteSpace: 'pre-wrap', color: '#444' }}>
                            <ReactMarkdown
                                remarkPlugins={[remarkGfm]}
                                rehypePlugins={[rehypeSanitize]}>
                                {agentDescription}
                            </ReactMarkdown>
                        </div> */}
                        <div className="break-line my-4"></div>
                        <div className="title mb-2 mt-3 text-center text-uppercase" style={{ fontSize: '16px' }}>Pulse Evaluation</div>
                        {/* <div className="title mb-2 mt-3">INVEST Scorecard</div> */}
                        <Box display="flex" alignItems="center" className="mb-2 mt-3">
                            <Typography className="title">INVEST Scorecard</Typography>

                            <Tooltip
                                title={<InvestTooltipContent col1="Dimension" col2="Info Content" rows={investRows} />}
                                arrow
                                placement="right"
                                componentsProps={{
                                    tooltip: {
                                        sx: {
                                            bgcolor: "white",
                                            color: "black",
                                            boxShadow: 3,
                                        },
                                    },
                                }}
                            >
                                <IconButton size="small" sx={{ ml: 1 }}>
                                    <InfoOutlinedIcon fontSize="small" />
                                </IconButton>
                            </Tooltip>
                        </Box>
                        <table className="table scorerTable">
                            <thead>
                                <tr>
                                    <th>Principle</th>
                                    <th>Status</th>
                                    <th>Observation</th>
                                </tr>
                            </thead>
                            <tbody>

                                {Object.entries(msg?.invest ?? {})
                                    .filter(([key]) => key !== "verdict")
                                    .map(([principle, details], index) => {
                                        const parsed = extractObservationData(details?.observation);

                                        return (
                                            <tr key={index}>
                                                <td>{principle}</td>
                                                <td>{details?.verdict}</td>
                                                <td className="scorerObservation">
                                                    <div><strong>Evidence:</strong> {parsed.evidence}</div>
                                                    <div><strong>Rule:</strong> <span className="text-uppercase">{parsed.invest}</span></div>
                                                    <div><strong>Reasoning:</strong> {parsed.reasoning}</div>
                                                    <div><strong>Impact:</strong> {parsed.impact}</div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                {/* {Object.entries(msg?.invest ?? {})
                                    .filter(([key]) => key !== "verdict")
                                    .map(([principle, details], index) => (
                                        <tr key={index}>
                                            <td>{principle}</td>
                                            <td>{details?.verdict}</td>
                                            <td>{details?.observation}</td>
                                        </tr>
                                    ))} */}

                                <tr>
                                    <td>
                                        <strong>Overall INVEST Verdict</strong>
                                    </td>
                                    <td>
                                        <strong>{msg?.invest?.verdict}</strong>
                                    </td>
                                    <td />
                                </tr>
                            </tbody>
                        </table>

                        <div className="break-line my-4"></div>



                        <Box display="flex" alignItems="center" className="mb-2 mt-3">
                            <Typography className="title">ISO/ISTQB® (Global) | ASTQB® (US) Maturity Scorecard </Typography>

                            <Tooltip
                                title={<InvestTooltipContent col1="Score" col2="Info Content" rows={istqbRows} disclaimer="*Scoring for Dimensions - Validation and Review are indicative assessment of the story" />}
                                arrow
                                placement="right"
                                componentsProps={{
                                    tooltip: {
                                        sx: {
                                            bgcolor: "white",
                                            color: "black",
                                            boxShadow: 3,
                                        },
                                    },
                                }}
                            >
                                <IconButton size="small" sx={{ ml: 1 }}>
                                    <InfoOutlinedIcon fontSize="small" />
                                </IconButton>
                            </Tooltip>
                        </Box>
                        <table className="table scorerTable">
                            <thead>
                                <tr>
                                    <th>Dimensions</th>
                                    <th>Score</th>
                                    <th>Observation</th>
                                </tr>
                            </thead>
                            <tbody>
                                {Object.entries(msg?.iso ?? {})
                                    .filter(([key]) => key !== "overall_level")
                                    .map(([dimension, details], index) => {
                                        const parsed = extractObservationData(details?.observation);

                                        return (
                                            <tr key={index}>
                                                <td>{dimension}</td>
                                                <td>{details?.level}</td>
                                                <td className="scorerObservation">
                                                    <div><strong>Evidence:</strong> {parsed.evidence}</div>
                                                    <div><strong>Rule:</strong><span className="text-uppercase"> {parsed.invest}</span></div>
                                                    <div><strong>Reasoning:</strong> {parsed.reasoning}</div>
                                                    <div><strong>Impact:</strong> {parsed.impact}</div>
                                                </td>
                                            </tr>
                                        );
                                    })}

                                <tr>
                                    <td>
                                        <strong>Overall ISO Level</strong>
                                    </td>
                                    <td>
                                        <strong>{msg?.iso?.overall_level}</strong>
                                    </td>
                                    <td />
                                </tr>
                            </tbody>
                        </table>


                        <div>
                            <div className="title mb-2">Summary</div>
                            <ul>
                                {(msg?.summary ?? []).map((rec, index) => (
                                    <li key={`summary-${index}`}>{rec}</li>
                                ))}
                            </ul>

                            {Array.isArray(msg?.recommendations?.invest) && msg?.recommendations?.invest.length > 0 && <><div className="title mb-2">INVEST Recommendations</div>
                                <ul>
                                    {(msg?.recommendations?.invest ?? []).map((rec, index) => (
                                        <li key={`invest-${index}`}>{rec}</li>
                                    ))}
                                </ul>
                            </>}

                            {Array.isArray(msg?.recommendations?.iso) && msg?.recommendations?.iso.length > 0 && <> <div className="title mb-2">ISO Recommendations</div>
                                <ul>
                                    {(msg?.recommendations?.iso ?? []).map((rec, index) => (
                                        <li key={`iso-${index}`}>{rec}</li>
                                    ))}
                                </ul>
                            </>
                            }
                        </div>



                        {Array.isArray(msg?.intervention) && msg.intervention.length > 0 && (
                            <>

                                <div className="title mb-2"> User Intervention Required</div>
                                <table className="table scorerTable">
                                    <thead>
                                        <tr>
                                            <th>Principle</th>
                                            <th>Action Required</th>
                                        </tr>
                                    </thead>
                                    <tbody >
                                        {msg.intervention.map((item, index) => {
                                            const formattedType = item?.type?.toUpperCase();
                                            const formattedArea =
                                                item?.area?.charAt(0).toUpperCase() + item?.area?.slice(1);

                                            return (
                                                <tr key={index}>
                                                    <td style={{
                                                        fontSize: "12px",
                                                        lineHeight: 1.4,
                                                        color: "#444",
                                                        padding: "6px 8px",
                                                        verticalAlign: "top",
                                                        wordBreak: "break-word",
                                                    }}>
                                                        {formattedType}.{formattedArea}
                                                    </td>
                                                    <td style={{
                                                        fontSize: "12px",
                                                        lineHeight: 1.4,
                                                        color: "#444",
                                                        padding: "6px 8px",
                                                        verticalAlign: "top",
                                                        wordBreak: "break-word",
                                                    }}>
                                                        {item?.reason}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </>
                        )}

                    </>
                ) : (
                    <>
                        <div className="mb-1">
                            Analysis complete. The user story is incomplete
                        </div>

                        {/* <div className="hardStopError">
                        The following items are missing.
                        <ul className="mt-3">
                            {msg?.hard_stops_detected?.map((item, index) => (
                                <li key={index}>{labelMap[item]}</li>
                            ))}
                        </ul>
                    </div> */}
                    </>
                )}
            </div>
        </>
    );
};

export default ScorerAgentResponse;
