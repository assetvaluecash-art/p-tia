import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useDispatch } from "react-redux";
import { Sparkles, SquarePen, Info } from "lucide-react";
import { IconButton, Tooltip } from "@mui/material";

import "../CLI/CliAgent.css";
import "./individualAgent.css";

import CliAgentHeader from "../CLI/CliAgentHeader";
import CliMatrix from "../CLI/CliMatrix";
import CliDataTable from "../CLI/CliDataTable";

import CreateTestCaseRun from "./CreateTestCaseRun";
import WorkflowPopup from "./WorkflowPopup";

import DescriptionIcon from "@mui/icons-material/Description";
import PsychologyIcon from "@mui/icons-material/Psychology";
import AutoAwesomeIcon from "@mui/icons-material/AutoAwesome";
import FactCheckIcon from "@mui/icons-material/FactCheck";
import CloudUploadIcon from "@mui/icons-material/CloudUpload";

import { setCollapsed } from "../../../common/sidebarSlice";
import { setSelectedTestAgentDetails } from "../testAgentSlice";

import {
    getWorkflowRuns,
    getDashboardSummary,
    getWorkflowRunDetails,
} from "./individualAgentService";

const STEP_CONFIG = [
    {
        title: "Input Sources",
        desc: "JIRA, Docs, Stories, Screenshots",
        icon: <DescriptionIcon />,
        className: "blue",
    },
    {
        title: "AI Analysis",
        desc: "Extract & analyze requirements",
        icon: <PsychologyIcon />,
        className: "green",
    },
    {
        title: "AI Processing",
        desc: "Generate structured test cases",
        icon: <AutoAwesomeIcon />,
        className: "blue",
    },
    {
        title: "Test Cases",
        desc: "Review & export results",
        icon: <FactCheckIcon />,
        className: "blue",
    },
    {
        title: "Push to JIRA",
        desc: "Sync test cases to JIRA",
        icon: <CloudUploadIcon />,
        className: "green",
    },
];

const TABLE_COLUMNS = {
    columnOrder: [
        { id: "run_id", order: 0 },
        { id: "source", order: 1 },
        { id: "story_id", order: 2 },
        { id: "screenshot", order: 3 },
        { id: "status", order: 4 },
        { id: "test_case_count", order: 5 },
        { id: "created_on", order: 6 },
        { id: "actions", order: 7 },
    ],
    columnDetails: [
        { id: "run_id", label: "Run ID" },
        { id: "source", label: "Source" },
        { id: "story_id", label: "Story ID" },
        { id: "screenshot", label: "SS" },
        { id: "status", label: "Status" },
        { id: "test_case_count", label: "TC" },
        { id: "created_on", label: "Created" },
        { id: "actions", label: "Actions" },
    ],
};

export default function IndividualAgent({ backToHome }) {
    const dispatch = useDispatch();

    const [workflowRuns, setWorkflowRuns] = useState([]);
    const [loading, setLoading] = useState(false);
    const [dashboardSummary, setDashboardSummary] = useState({
        total_runs: 0,
        success_rate: 0,
        avg_processing_time_minutes: 0,
        test_cases_generated: 0,
    });
    const [openWorkflowInfo, setOpenWorkflowInfo] = useState(false);
    const [showCreateRun, setShowCreateRun] = useState(false);
    const [selectedRun, setSelectedRun] = useState(null);

    const handleBack = () => {
        dispatch(setCollapsed(false));
        dispatch(setSelectedTestAgentDetails({}));
        backToHome();
    };

    const fetchWorkflowRuns = useCallback(async () => {
        try {
            setLoading(true);
            const response = await getWorkflowRuns();
            setWorkflowRuns(response || []);
        } catch (error) {
            console.error(error);
        } finally {
            setLoading(false);
        }
    }, []);

    const fetchDashboardSummary = useCallback(async () => {
        try {
            const response = await getDashboardSummary();
            setDashboardSummary(response || {});
        } catch (error) {
            console.error(error);
        }
    }, []);

    useEffect(() => {
        dispatch(setCollapsed(true));
        fetchWorkflowRuns();
        fetchDashboardSummary();
    }, [dispatch, fetchWorkflowRuns, fetchDashboardSummary]);

    const handleRunClick = async (workflowId) => {
        if (!workflowId) return;
        try {
            const response = await getWorkflowRunDetails(workflowId);
            setSelectedRun(response);
            setShowCreateRun(true);
        } catch (error) {
            console.error(error);
        }
    };

    const metrics = useMemo(
        () => [
            {
                id: "total_runs",
                label: "Total Runs",
                value: dashboardSummary.total_runs ?? 0,
                desc: "All time",
            },
            {
                id: "success_rate",
                label: "Success Rate",
                value: `${dashboardSummary.success_rate ?? 0}%`,
                desc: "Completed successfully",
            },
            {
                id: "avg_processing_time_minutes",
                label: "Avg. Processing Time",
                value: `${dashboardSummary.avg_processing_time_minutes ?? 0} min`,
                desc: "Per run",
            },
            {
                id: "test_cases_generated",
                label: "Test Cases Generated",
                value: dashboardSummary.test_cases_generated ?? 0,
                desc: "All time",
            },
        ],
        [dashboardSummary]
    );

    const table = useMemo(
        () => ({
            ...TABLE_COLUMNS,
            data: (workflowRuns || []).map((item) => {
                const id = item.tc_workflow_id;
                const completed =
                    String(item.status || "").toUpperCase() === "COMPLETED";

                return {
                    tc_workflow_id: id,
                    run_id: `RUN-${id}`,
                    source: item.item_type || "--",
                    story_id: item.story_id || "--",
                    screenshot: item.screenshot ? "Yes" : "No",
                    status: item.status,
                    test_case_count: item.test_case_count ?? "--",
                    created_on: item.created_on
                        ? new Date(item.created_on).toLocaleDateString()
                        : "--",
                    actions: {
                        preview: true,
                        previewUrl: String(id),
                        download: completed,
                        downloadUrl: completed
                            ? `/test_case_generation_v3/jobs/${id}/download`
                            : "",
                    },
                };
            }),
        }),
        [workflowRuns]
    );

    if (showCreateRun) {
        return (
            <div className="cliagent-root individual-agent-wrapper">
                <CreateTestCaseRun
                    runDetails={selectedRun}
                    onBack={() => {
                        setSelectedRun(null);
                        setShowCreateRun(false);
                    }}
                    refreshWorkflowRuns={fetchWorkflowRuns}
                    refreshDashboardSummary={fetchDashboardSummary}
                />
            </div>
        );
    }

    return (
        <div className="cliagent-root individual-agent-wrapper">
            <div className="cliagent-container">
                <CliAgentHeader
                    breadcrumbRoot="Test Agents"
                    eyebrow="Agent workspace"
                    title="Test Case Generation Agent"
                    description="Generate comprehensive test cases from JIRA, Azure, user stories, documents and screenshots using AI."
                    icon={Sparkles}
                    buttonIcon={SquarePen}
                    buttonLabel="Generate Test Cases"
                    onButtonClick={() => {
                        setSelectedRun(null);
                        setShowCreateRun(true);
                    }}
                    backToHome={handleBack}
                    extraActions={
                        <Tooltip title="Workflow Overview">
                            <IconButton
                                size="small"
                                className="individual-agent-info-btn"
                                onClick={() => setOpenWorkflowInfo(true)}
                                aria-label="Workflow overview"
                            >
                                <Info size={18} />
                            </IconButton>
                        </Tooltip>
                    }
                />

                <CliMatrix metrics={metrics} maxPerRow={4} />

                <CliDataTable
                    title="Test Case Generation Runs"
                    subtitle="Recent activity from Test Case Generation Agent"
                    badge={
                        loading
                            ? "Loading…"
                            : workflowRuns.length
                              ? `${workflowRuns.length} executed`
                              : undefined
                    }
                    tableData={table}
                    emptyMessage={
                        loading
                            ? "Loading workflow runs..."
                            : "No workflow runs found"
                    }
                    onPreview={(row) => handleRunClick(row?.tc_workflow_id)}
                    onRunIdClick={(_, row) =>
                        handleRunClick(row?.tc_workflow_id)
                    }
                />
            </div>

            <WorkflowPopup
                open={openWorkflowInfo}
                onClose={() => setOpenWorkflowInfo(false)}
                steps={STEP_CONFIG}
            />
        </div>
    );
}
