import React from "react";
import DataDisplay from "../DataDisplay";
import { extractUniqueSubFunctionNames } from "../testAgentFeature";
import { extractObservationData } from "./formatAgentResponse";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import InvestTooltipContent from "./InvestTooltipContent";
import {
    Box,
    Tooltip,
    Typography,
    IconButton,

} from "@mui/material";

const UpliftAgentResponse = ({ upliftResponse, impactedPaths }) => {
    const extractSteps = (edgeCases = []) => {
        if (!Array.isArray(edgeCases)) return [];

        return edgeCases.flatMap(item =>
            Array.isArray(item.steps) ? item.steps : []
        );
    };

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

    if (!upliftResponse) return null;

    const story = upliftResponse?.final_uplifted_story;
    const edgeCases = (story?.edge_cases || [])
        .map(item => {
            if (typeof item === "string") return item;
            if (item?.text) return item.text;
            if (Array.isArray(item?.steps)) return item.steps.join(", ");
            return null;
        })
        .filter(Boolean);
    // const edgeCases = extractSteps(story?.edge_cases)
    const domains = upliftResponse?.tags;
    const response = impactedPaths
    const invest = impactedPaths?.data?.last_iteration_scores?.invest || {}
    const iso = impactedPaths?.data?.last_iteration_scores?.iso || {}

    const impactPathList = response?.data?.sia || {}

    return (
        <>
            <div className="intermediate-msgs  p-2 mb-1 intermediate-msg">
                Refining user story and acceptance criteria for clarity,completeness and testability

            </div>

            <div className="intermediate-msgs  p-2 mb-1 intermediate-msg">
                Here's your uplifted user story:
            </div>

            <div className="receiver p-2 mb-3">

                <table className="table upliftedTable">
                    <tbody>
                        <tr>
                            <th>Issue ID</th>
                            <td>{story?.issue_id}</td>
                        </tr>
                        <tr>
                            <th>Title</th>
                            <td>{story?.title}</td>
                        </tr>
                        <tr>
                            <th>Description</th>
                            <td>{story?.description}</td>
                        </tr>
                    </tbody>
                </table>


                <div className="title mb-2">Acceptance Criteria</div>
                <table className="table upliftedTable">
                    <thead>
                        <tr>
                            <th>ID</th>
                            <th>Text</th>
                        </tr>
                    </thead>
                    <tbody>
                        {story?.acceptanceCriteria?.length ? (
                            story.acceptanceCriteria.map((ac) => (
                                <tr key={ac.id}>
                                    <td>{ac.id}</td>
                                    <td>{ac.text}</td>
                                </tr>
                            ))
                        ) : (
                            <tr>
                                <td colSpan="2">No acceptance criteria available</td>
                            </tr>
                        )}
                    </tbody>
                </table>


                <DataDisplay
                    type="string"
                    details={story?.businessValue}
                    heading="Business Value"
                />


                <DataDisplay
                    type="list"
                    details={story?.dor}
                    heading="Definition of Ready"
                />


                <DataDisplay
                    type="list"
                    details={story?.dod}
                    heading="Definition of Done"
                />

                <div className='title mb-4'>
                    High Level System Impact Analysis
                    {/* {impactPathList ?
                        <ul className="fw-normal" style={{ color: '#444' }}>
                            {impactPathList.map((item, idx) => (
                                <li key={idx}>{item}</li>
                            ))}
                        </ul> : <span className="fw-normal ps-2" style={{ color: '#444' }}>[ ]</span>} */}
                    <div className="mt-2 ms-3">
                        {impactPathList &&
                            Object.keys(impactPathList).length > 0 &&
                            Object.entries(impactPathList).map(([key, value]) => {
                                if (!value || value.length === 0) return null;

                                return (
                                    <div key={key} style={{ marginBottom: "12px" }}>
                                        <h4>{key}</h4>
                                        <ul className="fw-normal" style={{ color: '#444' }}>
                                            {value.map((item, index) => (
                                                <li key={index} className="mt-1">{item}</li>
                                            ))}
                                        </ul>
                                    </div>
                                );
                            })}
                    </div>
                </div>

                <DataDisplay
                    type="list"
                    details={story?.critical_validations}
                    heading="Critical Validations"
                />


                <DataDisplay
                    type="list"
                    details={story?.dependencies}
                    heading="Dependencies"
                />


                <DataDisplay
                    type="list"
                    details={edgeCases || []}
                    heading="Edge Cases"
                />


                <DataDisplay
                    type="table"
                    details={story?.nfrs}
                    heading="Non-Functional Requirements Specification"
                />

                {/* <DataDisplay type="trace table" details={reactTrace} heading="React Trace" /> */}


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
                <table className="table upliftedTable">
                    <thead>
                        <tr>
                            <th>Principle</th>
                            <th>Status</th>
                            <th>Observation</th>
                        </tr>
                    </thead>
                    <tbody>
                        {Object.entries(invest ?? {})
                            .filter(([key]) => key !== "verdict")
                            .map(([principle, details], index) => {
                                const parsed = extractObservationData(details?.observation);

                                return (
                                    <tr className="upliftedRow" key={index}>
                                        <td>{principle}</td>
                                        <td>{details?.verdict}</td>
                                        <td className="upliftedObservation">
                                            <div><strong>Evidence:</strong> {parsed.evidence}</div>
                                            <div><strong>Rule:</strong> <span className="text-uppercase">{parsed.invest}</span></div>
                                            <div><strong>Reasoning:</strong> {parsed.reasoning}</div>
                                            <div><strong>Impact:</strong> {parsed.impact}</div>
                                        </td>
                                    </tr>
                                );
                            })}
                        {/* {Object.entries(invest ?? {})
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
                                <strong>{invest?.verdict}</strong>
                            </td>
                            <td />
                        </tr>
                    </tbody>
                </table>

                <div className="break-line my-4"></div>


                {/* <div className="title mb-2">ISO/ISTQB® (Global) | ASTQB® (US) Maturity Scorecard</div> */}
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
                <table className="table upliftedTable">
                    <thead>
                        <tr>
                            <th>Dimensions</th>
                            <th>Score</th>
                            <th>Observation</th>
                        </tr>
                    </thead>
                    <tbody>
                        {Object.entries(iso ?? {})
                            .filter(([key]) => key !== "overall_level")
                            .map(([dimension, details], index) => {
                                const parsed = extractObservationData(details?.observation);

                                return (
                                    <tr className="upliftedRow" key={index}>
                                        <td>{dimension}</td>
                                        <td>{details?.level}</td>
                                        <td className="upliftedObservation">
                                            <div><strong>Evidence:</strong> {parsed.evidence}</div>
                                            <div><strong>Rule:</strong> <span className="text-uppercase">{parsed.invest}</span></div>
                                            <div><strong>Reasoning:</strong> {parsed.reasoning}</div>
                                            <div><strong>Impact:</strong> {parsed.impact}</div>
                                        </td>
                                    </tr>
                                );
                            })}
                        {/* {Object.entries(iso ?? {})
                            .filter(([key]) => key !== "overall_level")
                            .map(([dimension, details], index) => (
                                <tr key={index}>
                                    <td>{dimension}</td>
                                    <td>{details?.level}</td>
                                    <td>{details?.observation}</td>
                                </tr>
                            ))} */}

                        <tr>
                            <td>
                                <strong>Overall ISO Level</strong>
                            </td>
                            <td>
                                <strong>{iso?.overall_level}</strong>
                            </td>
                            <td />
                        </tr>
                    </tbody>
                </table>

            </div>
        </>
    );
};

export default UpliftAgentResponse;
