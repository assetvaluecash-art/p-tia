import React, { useState, useEffect } from 'react'
import NodeGraph from './NodeGraph.jsx';
import { atlasService } from './atlasService.js';

import Accordion from '@mui/material/Accordion';
import AccordionSummary from '@mui/material/AccordionSummary';
import AccordionDetails from '@mui/material/AccordionDetails';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { CircularProgress, Box, Dialog, IconButton } from '@mui/material';
import CloseIcon from "@mui/icons-material/Close";
import { sortByLabelPriority } from './sortLabels.js';

import { useDispatch, useSelector } from "react-redux";
import { setDomainMeta } from "./atlasSlice";

const colors = [
    '#ef4444',
    '#3b82f6',
    '#22c55e',
    '#ef4444',
    '#8b5cf6',
    '#f59e0b'
]


const AtlasSummary = ({ data, onNodeSelect }) => {
    const DomainCount = data;
    const [graphStats, setGraphStats] = useState({
        total_nodes: 0,
        total_relationships: 0
    });

    const [spineList, setSpineList] = useState([]);
    const [spineLoading, setSpineLoading] = useState(false);

    const [graphData, setGraphData] = useState(null);
    const [graphLoading, setGraphLoading] = useState(false);
    const [openGraphModal, setOpenGraphModal] = useState(false);

    const [selectedSubFunction, setSelectedSubFunction] = useState("");

    const [expandedPanel, setExpandedPanel] = useState(false);
    const [expandedFunction, setExpandedFunction] = useState(false);

    const domainName = DomainCount?.[0]?.domain;

    const dispatch = useDispatch();
    const cachedMeta = useSelector(
        (state) => state.atlas.domainMeta[domainName]
    );

    const sortedDomainCount = React.useMemo(() => {
        return sortByLabelPriority(DomainCount);
    }, [DomainCount]);

    useEffect(() => {
        if (!domainName) return;
        setSelectedSubFunction("");
        setGraphData(null);
        setOpenGraphModal(false);

        setExpandedPanel(false);
        setExpandedFunction(false);

        if (cachedMeta) {
            setSpineList(cachedMeta.spineList || []);
            setGraphStats(cachedMeta.graphStats || {});
            return;
        }
        fetchAll();

    }, [domainName]);

    const fetchAll = async () => {
        try {
            setSpineLoading(true);

            const [spineRes, statsRes] = await Promise.all([
                atlasService.getFullSpineHierarchy(domainName),
                atlasService.getDomainGraphStats(domainName)
            ]);

            const spineFormatted = spineRes.data.flatMap(item => item.productLines);

            setSpineList(spineFormatted);
            setGraphStats(statsRes);
            dispatch(setDomainMeta({
                domain: domainName,
                spineList: spineFormatted,
                graphStats: statsRes
            }));

        } catch (err) {
            console.error(err);
        } finally {
            setSpineLoading(false);
        }
    };

    const fetchNodeGraph = async (name, domain) => {
        try {
            setGraphLoading(true);

            setSelectedSubFunction(name);

            const data = await atlasService.getNodeGraphByName(domain, name);

            setGraphData(data);

        } catch (err) {
            console.error("Graph API failed:", err);
        } finally {
            setGraphLoading(false);
        }
    };

    const Chip = ({ value, color }) => (
        <div
            className="chip"
            style={{
                '--chip-color': color,
                '--chip-bg': `${color}15`
            }}
        >
            <div className="chip-value" style={{ color }}>
                {value.domain_label_count}
            </div>
            <div className="chip-label">{value.label}</div>
        </div>
    );

    const NodeDistributor = ({ value, color, totalNodes }) => {
        const percent = totalNodes
            ? ((value.domain_label_count / totalNodes) * 100).toFixed(2)
            : 0;

        return (
            <div
                className="node-card"
                style={{
                    "--node-color": color,
                    "--node-bg": `${color}15`
                }}
                onClick={() => showNode(value)}
            >
                <div className="node-label">{value.label}</div>

                <div className="node-value">
                    {value.domain_label_count}
                </div>

                <div className="node-percent">
                    {percent}% of total
                </div>

                <div className="node-progress">
                    <div
                        className="node-progress-bar"
                        style={{ width: `${percent}%` }}
                    />
                </div>
            </div>
        );
    };

    const showNode = (value) => {
        const domain = DomainCount[0]?.domain;

        if (onNodeSelect) {
            onNodeSelect({
                domain,
                label: value.label
            });
        }
    };


    return (
        <div className=''>
            <div className='kgViewer'>
                <div className='heading'>
                    <div className='sub-heading'>
                        <div className="headline">{DomainCount[0]?.domain.replace(/_/g, " ").replace(/\b\w/g, (char) => char.toUpperCase())}</div>
                        <div>
                            Spine hierarchy <span style={{ margin: "0 6px" }}>•</span>
                            Knowledge Nodes <span style={{ margin: "0 6px" }}>•</span>
                            Relationship Network
                        </div>
                    </div>
                    <div className='countDetails'>
                        {graphStats.total_nodes} Total Nodes • {graphStats.total_relationships} relationships
                    </div>
                </div>
                <div className='count mt-4'>
                    <div className="summary-domains  " >
                        {sortedDomainCount.map((item, i) => {
                            const color = colors[i % colors.length];
                            return <Chip key={`t-${i}`} value={item} color={color} />
                        })}
                    </div>
                </div>
                <div className='row mt-4 atlas-panels-row'>
                    <div className='col-6'>
                        <div className='spine-box'>
                            <div className='header-atlas'>Spine Hierarchy</div>

                            <div className='p-3'>
                                {spineLoading ? (
                                    <Box
                                        sx={{
                                            display: "flex",
                                            justifyContent: "center",
                                            alignItems: "center",
                                            height: "250px"
                                        }}
                                    >
                                        <CircularProgress />
                                    </Box>
                                ) : (
                                    spineList.map((productLine, i) => (
                                        <Accordion
                                            key={i}
                                            expanded={expandedPanel === i}
                                            onChange={() =>
                                                setExpandedPanel(expandedPanel === i ? false : i)
                                            }
                                        >
                                            {/* PRODUCT LINE */}
                                            <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                                                <div className="spine-row">
                                                    <div className="spine-left">
                                                        <span className="spine-dot dot-purple" />
                                                        <span className="spine-name">
                                                            {productLine.name}
                                                        </span>
                                                    </div>

                                                    {/* Function count */}
                                                    <div className="spine-count">
                                                        {productLine.functions?.length || 0} fn
                                                    </div>
                                                </div>
                                            </AccordionSummary>

                                            <AccordionDetails>
                                                {productLine.functions?.map((func, idx) => (
                                                    <Accordion
                                                        key={idx}
                                                        sx={{ boxShadow: "none" }}
                                                        expanded={expandedFunction === `${i}-${idx}`}
                                                        onChange={() =>
                                                            setExpandedFunction(
                                                                expandedFunction === `${i}-${idx}` ? false : `${i}-${idx}`
                                                            )
                                                        }
                                                    >

                                                        {/* FUNCTION */}
                                                        <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                                                            <div className="spine-row w-100">
                                                                <span>{func.name}</span>

                                                                {/* SubFunction count */}
                                                                <span className="spine-count">
                                                                    {func.size || 0} subfn
                                                                </span>
                                                            </div>
                                                        </AccordionSummary>

                                                        {/* SUB FUNCTIONS */}
                                                        <AccordionDetails>
                                                            {func.subFunctions?.length ? (
                                                                func.subFunctions.map((sub, subIdx) => (
                                                                    <div
                                                                        key={subIdx}
                                                                        style={{
                                                                            padding: "6px 12px",
                                                                            cursor: "pointer",
                                                                            borderRadius: "6px"
                                                                        }}
                                                                        onClick={() => fetchNodeGraph(sub.name, productLine.domain)}
                                                                        className="subfunction-item"
                                                                    >
                                                                        • {sub.name}
                                                                    </div>
                                                                ))
                                                            ) : (
                                                                <div style={{ color: "#999" }}>
                                                                    No sub-functions
                                                                </div>
                                                            )}
                                                        </AccordionDetails>

                                                    </Accordion>
                                                ))}
                                            </AccordionDetails>
                                        </Accordion>
                                    ))
                                )}
                            </div>
                        </div>
                    </div>
                    <div className='col-6'>
                        <div className='box graph-overview-box'>
                            <div className='header-atlas'>
                                Graph Overview
                            </div>

                            {/* SubFunction Name */}
                            {selectedSubFunction && (
                                <div
                                    style={{
                                        fontSize: "0.85rem",
                                        fontWeight: 500,
                                        color: "#6b7280",
                                        padding: "4px 12px",
                                        display: "flex",
                                        justifyContent: "center",
                                        flexShrink: 0,
                                    }}
                                >
                                    <span
                                        style={{
                                            background: "#e3f2fd",
                                            color: "#1976d2",
                                            padding: "4px 10px",
                                            borderRadius: "12px",
                                            fontSize: "0.85rem",
                                            fontWeight: 600,
                                        }}
                                    >
                                        {selectedSubFunction}
                                    </span>
                                </div>
                            )}

                            <div
                                className='graph-overview-body'
                                style={{ cursor: 'pointer' }}
                            >
                                {/* Expand Button (overlay) */}
                                <div
                                    style={{
                                        position: "absolute",
                                        top: 10,
                                        right: 10,
                                        zIndex: 10,
                                    }}
                                >
                                    <button
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            setOpenGraphModal(true);
                                        }}
                                        style={{
                                            display: "flex",
                                            alignItems: "center",
                                            gap: "6px",

                                            background: "rgba(25, 118, 210, 0.08)",
                                            color: "#1976d2",

                                            border: "1px solid rgba(25, 118, 210, 0.3)",
                                            borderRadius: "8px",

                                            padding: "6px 10px",
                                            fontSize: "0.85rem",
                                            fontWeight: 600,

                                            cursor: "pointer",
                                            backdropFilter: "blur(4px)",

                                            transition: "all 0.2s ease",
                                        }}
                                        onMouseEnter={(e) => {
                                            e.currentTarget.style.background = "rgba(25, 118, 210, 0.15)";
                                            e.currentTarget.style.transform = "translateY(-1px)";
                                            e.currentTarget.style.boxShadow = "0 2px 6px rgba(0,0,0,0.1)";
                                        }}
                                        onMouseLeave={(e) => {
                                            e.currentTarget.style.background = "rgba(25, 118, 210, 0.08)";
                                            e.currentTarget.style.transform = "translateY(0)";
                                            e.currentTarget.style.boxShadow = "none";
                                        }}
                                    >
                                        ⤢ Expand
                                    </button>
                                </div>
                                {!graphData && !graphLoading && (
                                    <div style={{
                                        height: "100%",
                                        display: "flex",
                                        alignItems: "center",
                                        justifyContent: "center",
                                        color: "#999"
                                    }}>
                                        Select a sub-function to view graph
                                    </div>
                                )}

                                {/* Graph */}
                                <NodeGraph graphData={graphData} loading={graphLoading} />
                            </div>
                        </div>
                        <Dialog
                            open={openGraphModal}
                            onClose={() => setOpenGraphModal(false)}
                            fullWidth
                            maxWidth="xl"
                        >
                            {/* Header */}
                            <div
                                style={{
                                    display: "flex",
                                    justifyContent: "space-between",
                                    alignItems: "center",
                                    padding: "10px 16px",
                                    borderBottom: "1px solid #eee"
                                }}
                            >
                                <div style={{ fontWeight: 600 }}>
                                    Graph View {selectedSubFunction && `- ${selectedSubFunction}`}
                                </div>

                                <IconButton onClick={() => setOpenGraphModal(false)}>
                                    <CloseIcon />
                                </IconButton>
                            </div>

                            {/* Expanded Graph */}
                            <div style={{ height: "80vh", width: "100%" }}>
                                <NodeGraph graphData={graphData} loading={graphLoading} />
                            </div>
                        </Dialog>
                    </div>
                </div>

                <div className='count mt-4'>
                    <div className='header-atlas'>Node Distribution - Click to Explore in Node Explorer</div>
                    <div className="nodesummary-domains cursor-pointer" >
                        {sortedDomainCount.map((item, i) => {
                            const color = colors[i % colors.length];
                            return <NodeDistributor key={`t-${i}`} value={item} color={color} totalNodes={graphStats.total_nodes} />
                        })}
                    </div>
                </div>


            </div>
        </div>
    )
}

export default AtlasSummary;
