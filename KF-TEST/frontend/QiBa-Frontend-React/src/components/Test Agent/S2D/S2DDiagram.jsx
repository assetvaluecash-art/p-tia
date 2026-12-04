import React, { useState } from "react";
import { Box, Typography, Popper, Paper } from "@mui/material";
import LandingPage from '../LandingPage/LandingPage';
import uus from '../../../assets/scoringagent/uus.svg'
import cr from '../../../assets/scoringagent/cr.svg'
import dft from '../../../assets/scoringagent/dft.svg'
import ie from '../../../assets/scoringagent/ie.svg'
import iso from '../../../assets/scoringagent/iso.svg'
import msg from '../../../assets/scoringagent/msg.svg'
import rfe from '../../../assets/scoringagent/rfe.svg'
import soda from '../../../assets/scoringagent/soda.svg'
import su from '../../../assets/scoringagent/su.svg'
import InfoOutlineIcon from '@mui/icons-material/InfoOutline';

export default function S2DDiagram() {
    const [anchorEl, setAnchorEl] = useState(null);
    const landingPageSteps = [
        {
            id: "1",
            title: "Upload User Story",
            functionality: "Story intake · JIRA ID / Text",
            underTheHood: "Schema validation · Parsing · JIRA MCP Integration",
            icon: uus,
        },
        {
            id: "2",
            title: "Score & Uplift Story for Test Readiness​",
            functionality: "Readiness score · AC uplift · Impact function generation",
            underTheHood: "Ambiguity detection → Guided AC uplift (ISTQB / INVEST) · Embeddings for domain & functional tags",
            icon: su,
        },
        {
            id: "3",
            title: "Design AC derived and Impact-Aware Test Scenarios​",
            functionality: "AC-aligned scenarios · Impact coverage · Scenario matrix",
            underTheHood: "AC decomposition · Neo4j traversal · Weaviate evidence · Impact-based additional scenarios",
            icon: dft,
        },
        {
            id: "4",
            title: "Risk Profiling (Rule-Based + Historical Signals)​",
            functionality: "Deterministic banking risk · Amplifiers from scientific evidence",
            underTheHood: "Tier-1 banking risk rules · Tier-2 defect signals · Fusion rationale for final risk",
            icon: cr,
        },
        {
            id: "5",
            title: "Reuse Check from Knowledge Base (Weaviate)",
            functionality: "Reuse suggestions · Delta-to-fit · Dedup",
            underTheHood: "Vector retrieval · Risk-aware reuse evaluator",
            icon: ie,
        },
        {
            id: "6",
            title: "SME Review (Human-in-the-Loop)",
            functionality: "Approve/edit · Comments · Gate pass",
            underTheHood: "Audit trail · Risk- or policy-triggered gating",
            icon: iso,
        },
        {
            id: "7",
            title: "Generate Test Cases (CIT / SIT / UAT)",
            functionality: "Phase-wise TCs by intent · Execution priority · Expected results",
            underTheHood: "CIT/SIT/UAT shaping · Risk-based prioritization · Coverage balancing",
            icon: msg,
        },
        {
            id: "8",
            title: "Generate BDD Scenarios",
            functionality: "Feature files · Step definition reuse",
            underTheHood: "OCR/Vision ingestion · Deterministic Gherkin transform · Step library alignment",
            icon: rfe,
        },
        {
            id: "9",
            title: "Download Execution-Ready Assets",
            functionality: "Export bundle · Excel test cases · BDD feature files",
            underTheHood: "Packaging · Integrity checks · Traceability metadata",
            icon: soda,
        },
    ];


    const handleMouseEnter = (event) => {
        setAnchorEl(event.currentTarget);
    };

    const handleMouseLeave = () => {
        setAnchorEl(null);
    };

    const open = Boolean(anchorEl);

    return (
        <>
            <Typography
                onMouseEnter={handleMouseEnter}
                onMouseLeave={handleMouseLeave}
                sx={{ cursor: "pointer", color: "blue" }}
            >
                <InfoOutlineIcon />
            </Typography>

            <Popper open={open} anchorEl={anchorEl} placement="bottom">
                <Paper
                    elevation={3}
                    sx={{
                        p: 2,
                        width: 'auto',
                        maxHeight: 'auto',
                        overflow: "auto",
                        marginLeft: '10%'
                    }}
                    onMouseEnter={handleMouseEnter}
                    onMouseLeave={handleMouseLeave}
                >
                    <LandingPage steps={landingPageSteps}></LandingPage>
                </Paper>
            </Popper>
        </>
    );
}