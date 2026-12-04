import React, { useState, useEffect, useRef } from "react";

import { getPlatformDetails } from "../S2D/s2dService";
import getUserDataFromLocalStorage from "../../LocalStorage/localStorageService";

import { ReactSVG } from "react-svg";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import back from "../../../assets/back.svg";
import "./createTestCaseRun.css"
import { showAlert } from "../../../common/AlertMessage";

import AgentBreadcrumbHeader from "./AgentBreadcrumbHeader";
import WorkflowPopup from "./WorkflowPopup";

import {
    Box,
    Button,
    Card,
    CardContent,
    Grid,
    MenuItem,
    Select,
    TextField,
    Typography,
    LinearProgress,
} from "@mui/material";

import CloudUploadOutlinedIcon from "@mui/icons-material/CloudUploadOutlined";
import InsertDriveFileOutlinedIcon from "@mui/icons-material/InsertDriveFileOutlined";
import ImageOutlinedIcon from "@mui/icons-material/ImageOutlined";
import DownloadOutlinedIcon from "@mui/icons-material/DownloadOutlined";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import AssignmentIcon from "@mui/icons-material/AssignmentIndOutlined"
import DescriptionIcon from "@mui/icons-material/Description";
import PsychologyIcon from "@mui/icons-material/Psychology";
import AutoAwesomeIcon from "@mui/icons-material/AutoAwesome";
import FactCheckIcon from "@mui/icons-material/FactCheck";
import CloudUploadIcon from "@mui/icons-material/CloudUpload";
import CloseIcon from "@mui/icons-material/Close";
import DescriptionOutlinedIcon from "@mui/icons-material/DescriptionOutlined"

import { generateTestCases, createTestCaseStream, downloadGeneratedFile, pushFileToJira } from "./individualAgentService";

const STEP_CONFIG = [
    {
        title: "Input Sources",
        desc: "JIRA, Docs, Stories, Screenshots",
        icon: <DescriptionIcon />,
        className: "blue"
    },
    {
        title: "AI Analysis",
        desc: "Extract & analyze requirements",
        icon: <PsychologyIcon />,
        className: "green"
    },
    {
        title: "AI Processing",
        desc: "Generate structured test cases",
        icon: <AutoAwesomeIcon />,
        className: "blue"
    },
    {
        title: "Test Cases",
        desc: "Review & export results",
        icon: <FactCheckIcon />,
        className: "blue"
    },
    {
        title: "Push to JIRA",
        desc: "Sync test cases to JIRA",
        icon: <CloudUploadIcon />,
        className: "green"
    }
];

export default function CreateTestCaseRun({ onBack, refreshWorkflowRuns, refreshDashboardSummary, runDetails }) {
    const [jiraId, setJiraId] = useState("");
    const [tool, setTool] = useState("");
    const [platforms, setPlatforms] = useState([]);
    const [uploadedFiles, setUploadedFiles] = useState([]);
    const MAX_FILES = 5;
    const [screenshots, setScreenshots] = useState([]);
    const MAX_SCREENSHOTS = 5;
    const [loadingPlatforms, setLoadingPlatforms] = useState(false);
    const [openWorkflowInfo, setOpenWorkflowInfo] = useState(false);

    const [isGenerating, setIsGenerating] = useState(false);
    const [showBottomPanels, setShowBottomPanels] = useState(false);
    const [jobStatus, setJobStatus] = useState(null);
    const [generatedArtifact, setGeneratedArtifact] = useState(null);
    const [downloadUrl, setDownloadUrl] = useState("");
    const [workflowId, setWorkflowId] = useState(null);

    const [showUrlInput, setShowUrlInput] = useState(false);
    const [figmaUrl, setFigmaUrl] = useState("");
    const [urlInput, setUrlInput] = useState("");

    const [inputTab, setInputTab] = useState("tool");

    const [activityHistory, setActivityHistory] = useState([]);
    const eventSourceRef = useRef(null);

    const [activeTab, setActiveTab] = useState("screenshots");

    const [referenceType, setReferenceType] = useState("story");
    const [referenceStoryId, setReferenceStoryId] = useState("");
    const [referenceFile, setReferenceFile] = useState(null);

    const isGenerateDisabled =
        (
            inputTab === "tool"
                ? !jiraId?.trim() || !tool
                : uploadedFiles.length === 0
        ) ||
        isGenerating ||
        (
            jobStatus &&
            jobStatus.status !== "COMPLETED" &&
            jobStatus.status !== "FAILED"
        );

    const getDisplayMessage = (message) =>
        message
            ?.replace("Stage:", "")
            ?.replaceAll("_", " ")
            ?.toLowerCase()
            ?.replace(/\b\w/g, (c) => c.toUpperCase());

    useEffect(() => {
        if (!runDetails) return;

        setJiraId(runDetails.story_id || "");
        setTool(runDetails.platform_name || "");
        setWorkflowId(runDetails.tc_workflow_id);

        setJobStatus({
            status: runDetails.status,
            progress:
                runDetails.status === "COMPLETED"
                    ? 100
                    : runDetails.status === "FAILED"
                        ? 0
                        : 0,
        });

        setShowBottomPanels(true);

        if (runDetails.status === "COMPLETED") {
            setGeneratedArtifact({
                file_name: `TestCases_${runDetails.tc_workflow_id}.xlsx`,
            });

            setDownloadUrl(
                `/test_case_generation_v3/jobs/${runDetails.tc_workflow_id}/download`
            );
        } else {
            setGeneratedArtifact(null);
            setDownloadUrl("");
        }
    }, [runDetails]);

    const isViewMode = !!runDetails;


    const fetchPlatformDetails = async () => {
        try {
            setLoadingPlatforms(true);

            const { emailId } = getUserDataFromLocalStorage();

            const response = await getPlatformDetails(emailId);

            setPlatforms(response?.platforms || []);

            setTool(response?.defaultValue || "");
        } catch (error) {
            console.error(
                "Failed to fetch platform details",
                error
            );
        } finally {
            setLoadingPlatforms(false);
        }
    };

    const handleReferenceFileUpload = (event) => {
        const file = event.target.files?.[0];

        if (!file) return;

        setReferenceFile(file);
    };

    const removeReferenceFile = () => {
        setReferenceFile(null);
    };

    const handleFiles = (files) => {
        const selectedFiles = Array.from(files);

        const totalFiles =
            uploadedFiles.length + selectedFiles.length;

        if (totalFiles > MAX_FILES) {
            showAlert(
                `Maximum ${MAX_FILES} document files allowed`,
                "error"
            );
            return;
        }

        setUploadedFiles((prev) => [
            ...prev,
            ...selectedFiles,
        ]);
    };

    const handleFileChange = (event) => {
        handleFiles(event.target.files);

        event.target.value = "";
    };

    const handleDragOver = (event) => {
        event.preventDefault();
    };

    const handleDrop = (event) => {
        event.preventDefault();

        handleFiles(event.dataTransfer.files);
    };

    const removeFile = (index) => {
        setUploadedFiles((prev) =>
            prev.filter((_, i) => i !== index)
        );
    };

    const handleScreenshotUpload = (event) => {
        const files = Array.from(event.target.files);

        const imageFiles = files.filter((file) =>
            file.type.startsWith("image/")
        );

        if (
            screenshots.length + imageFiles.length >
            MAX_SCREENSHOTS
        ) {
            showAlert(
                `Maximum ${MAX_SCREENSHOTS} screenshots allowed`,
                "error"
            );
            return;
        }

        const newImages = imageFiles.map((file) => ({
            file,
            preview: URL.createObjectURL(file),
        }));

        setScreenshots((prev) => [
            ...prev,
            ...newImages,
        ]);

        event.target.value = "";
    };

    const removeScreenshot = (index) => {
        setScreenshots((prev) =>
            prev.filter((_, i) => i !== index)
        );
    };

    const handleGenerateTestCases = async () => {
        try {

            setIsGenerating(true);

            const response =
                await generateTestCases({
                    storyId: jiraId,
                    storyText: "",
                    documents: uploadedFiles,
                    screenshots,
                    figmaUrl,
                    // referenceContent: {
                    //     type: referenceType,
                    //     storyId:
                    //         referenceType === "story"
                    //             ? referenceStoryId
                    //             : null,
                    //     file:
                    //         referenceType === "file"
                    //             ? referenceFile
                    //             : null,
                    // },
                });

            setShowBottomPanels(true);
            setActivityHistory([]);
            setGeneratedArtifact(null);
            setDownloadUrl("");
            setJobStatus({
                status: "RECEIVED",
                stage: "RECEIVED",
                progress: 0
            });

            setWorkflowId(null);

            setWorkflowId(response.workflow_id);

            startProgressStream(response.stream_url);

            setJobStatus({
                status: response.status,
                stage: response.stage,
                progress: 0
            });

            showAlert(
                "Test case generation started",
                "success"
            );

        } catch (error) {

            console.error(error);

            setIsGenerating(false);
            setShowBottomPanels(false);
            setActivityHistory([]);
            setGeneratedArtifact(null);
            setJobStatus(null);

            const errorMessage =
                error?.response?.data?.details?.[0]?.issue ||
                error?.response?.data?.message ||
                error?.message ||
                "Failed to start test case generation";

            showAlert(
                error?.message ||
                "Failed to start test case generation",
                "error"
            );
        }
    };


    const startProgressStream = (streamUrl) => {

        if (eventSourceRef.current) {
            eventSourceRef.current.abort();
        }
        eventSourceRef.current =
            createTestCaseStream(streamUrl, {
                onProgress: (data) => {
                    setJobStatus({
                        status: data.status,
                        progress: data.progress,
                    });

                    setActivityHistory((prev) => {
                        const alreadyExists = prev.some(
                            (item) =>
                                item.message === data.message &&
                                item.status === data.status
                        );

                        if (alreadyExists) {
                            return prev;
                        }

                        return [
                            ...prev,
                            {
                                status: data.status,
                                progress: data.progress,
                                message: data.message,
                                timestamp: data.timestamp,
                            },
                        ];
                    });
                },

                onComplete: (finalResponse) => {

                    const responseData = finalResponse?.data;

                    // stream returned a failure
                    if (
                        responseData?.ok === false ||
                        responseData?.status === "FAILED" ||
                        responseData?.data?.status === "FAILED"
                    ) {

                        setJobStatus({
                            status: "FAILED",
                            progress: 0,
                        });

                        setGeneratedArtifact(null);
                        setDownloadUrl("");

                        setActivityHistory((prev) => [
                            ...prev,
                            {
                                status: "FAILED",
                                progress: prev.at(-1)?.progress || 0,
                                message: "Stage: FAILED",
                                timestamp: new Date().toISOString(),
                            },
                        ]);

                        setIsGenerating(false);

                        refreshWorkflowRuns?.();
            refreshDashboardSummary?.();

                        showAlert(
                            responseData?.error ||
                            "Test case generation failed",
                            "error"
                        );

                        return;
                    }

                    // success
                    setActivityHistory((prev) => [
                        ...prev,
                        {
                            status: "COMPLETED",
                            progress: 100,
                            message: "Stage: COMPLETED",
                            timestamp: new Date().toISOString(),
                        },
                    ]);

                    setJobStatus({
                        status: "COMPLETED",
                        progress: 100,
                    });

                    setDownloadUrl(
                        responseData.download_url
                    );

                    setGeneratedArtifact({
                        file_name: `TestCases_${responseData.workflow_id}.xlsx`,
                    });

                    setIsGenerating(false);

                    refreshWorkflowRuns?.();
                    refreshDashboardSummary?.();

                    showAlert(
                        "Test cases generated successfully",
                        "success"
                    );
                },

                onError: (error) => {
                    console.error("Stream error:", error);

                    setJobStatus({
                        status: "FAILED",
                        progress: 0
                    });

                    setGeneratedArtifact(null);
                    setDownloadUrl("");

                    setActivityHistory(prev => [
                        ...prev,
                        {
                            status: "FAILED",
                            progress: prev.at(-1)?.progress || 0,
                            message: "Stage: FAILED",
                            timestamp: new Date().toISOString(),
                        }
                    ]);

                    setIsGenerating(false);

                    showAlert(
                        "Streaming connection failed",
                        "error"
                    );
                },
            });
    };

    const handleDownload = async () => {
        try {
            const blob =
                await downloadGeneratedFile(
                    downloadUrl
                );

            const url =
                window.URL.createObjectURL(blob);

            const link =
                document.createElement("a");

            link.href = url;

            link.download =
                generatedArtifact.file_name;

            document.body.appendChild(link);

            link.click();

            showAlert(
                "File downloaded successfully",
                "success"
            );

            link.remove();

            window.URL.revokeObjectURL(url);
        } catch (error) {
            console.error(error);

            showAlert(
                "Failed to download file",
                "error"
            );
        }
    };

    const handlePushToJira = async () => {
        try {
            const blob =
                await downloadGeneratedFile(
                    downloadUrl
                );

            await pushFileToJira(
                jiraId,
                blob,
                generatedArtifact.file_name
            );

            showAlert(
                "File pushed to Jira successfully",
                "success"
            );
        } catch (error) {
            console.error(error);

            showAlert(
                error?.message ||
                "Failed to push file to Jira",
                "error"
            );
        }
    };

    const handleAddUrl = () => {
        const trimmedUrl = urlInput.trim();

        if (!trimmedUrl) {
            return;
        }

        if (
            !trimmedUrl.includes("figma.com")
        ) {
            showAlert(
                "Only Figma URL is allowed",
                "error"
            );
            return;
        }

        setFigmaUrl(trimmedUrl);

        setUrlInput("");

        setShowUrlInput(false);

        showAlert(
            "Figma URL added successfully",
            "success"
        );
    };

    const removeFigmaUrl = () => {
        setFigmaUrl("");
    };

    useEffect(() => {
        return () => {
            if (eventSourceRef.current) {
                eventSourceRef.current.abort();
                eventSourceRef.current = null;
            }
        };
    }, []);

    useEffect(() => {
        if (!runDetails) {
            fetchPlatformDetails();
        }
    }, [runDetails]);


    return (
        <div className="create-run-container">
            <AgentBreadcrumbHeader
                items={[
                    {
                        label: "Test Case Generation Agent",
                        onClick: () => onBack()
                    },
                    {
                        label: isViewMode
                            ? `RUN-${runDetails?.tc_workflow_id || ""}`
                            : "Generate Test Cases"
                    }
                ]}
                showWorkflowInfo
                onWorkflowClick={() =>
                    setOpenWorkflowInfo(true)
                }
                description={
                    isViewMode
                        ? undefined
                        : "Provide the requirement context and supporting artefacts. Pulse will generate structured test cases from your inputs."
                }
            />
            {!isViewMode && (
                <div className="input-section-card">

                    <div className="section-heading">
                        <h3>Provide your inputs</h3>
                        <p>
                            Add any of the following sources to help AI generate accurate test cases
                        </p>
                    </div>

                    <div className="input-cards-row">

                        <div className="input-card">

                            <div className="card-header">
                                <div className="card-icon blue-bg">
                                    {inputTab === "tool" ? (
                                        <AssignmentIcon />
                                    ) : (
                                        <InsertDriveFileOutlinedIcon />
                                    )}
                                </div>

                                <div>
                                    <h4>
                                        {inputTab === "tool"
                                            ? "Test Management Tool"
                                            : "Document Files"}
                                    </h4>

                                    <p>
                                        {inputTab === "tool"
                                            ? "Fetch details from your tool"
                                            : "Upload BRD, PRD, SRS or any relevant documents"}
                                    </p>
                                </div>
                            </div>

                            <div className="tab-wrapper">

                                <div className="tab-header">

                                    <button
                                        className={`tab-btn ${inputTab === "tool" ? "active" : ""
                                            }`}
                                        onClick={() => setInputTab("tool")}
                                    >
                                        Tool
                                    </button>

                                    <button
                                        className={`tab-btn ${inputTab === "document" ? "active" : ""
                                            }`}
                                        onClick={() => setInputTab("document")}
                                    >
                                        Documents
                                    </button>

                                </div>

                                <div className="tab-content">

                                    {inputTab === "tool" && (
                                        <>
                                            <label>Select Tool</label>

                                            <Select
                                                fullWidth
                                                value={tool}
                                                displayEmpty
                                                disabled={
                                                    loadingPlatforms || isViewMode
                                                }
                                                onChange={(e) =>
                                                    setTool(e.target.value)
                                                }
                                            >
                                                {platforms.map((platform) => (
                                                    <MenuItem
                                                        key={platform}
                                                        value={platform}
                                                    >
                                                        {platform}
                                                    </MenuItem>
                                                ))}
                                            </Select>

                                            <label
                                                style={{
                                                    marginTop: "16px",
                                                    display: "block",
                                                }}
                                            >
                                                ID (User Story / Issue)
                                            </label>

                                            <TextField
                                                disabled={isViewMode}
                                                fullWidth
                                                placeholder="e.g., PROJ-1234"
                                                value={jiraId}
                                                onChange={(e) => {
                                                    const value = e.target.value
                                                        .toUpperCase()
                                                        .replace(/[^A-Z0-9-]/g, "");

                                                    setJiraId(value);
                                                }}
                                            />
                                        </>
                                    )}

                                    {inputTab === "document" && (
                                        <>
                                            <div
                                                className={`document-content ${uploadedFiles.length === 0
                                                    ? "empty-state-layout"
                                                    : "filled-state-layout"
                                                    }`}
                                            >
                                                {uploadedFiles.length < MAX_FILES && (
                                                    <div
                                                        className="upload-zone"
                                                        onDragOver={handleDragOver}
                                                        onDrop={handleDrop}
                                                        onClick={() =>
                                                            document
                                                                .getElementById(
                                                                    "document-upload"
                                                                )
                                                                .click()
                                                        }
                                                    >
                                                        <input
                                                            id="document-upload"
                                                            type="file"
                                                            multiple
                                                            accept=".pdf,.doc,.docx,.txt"
                                                            hidden
                                                            onChange={handleFileChange}
                                                        />

                                                        <div className="file-input">
                                                            <CloudUploadOutlinedIcon />
                                                            <h5>
                                                                Drag & drop files here
                                                            </h5>
                                                        </div>

                                                        <span>
                                                            or click to browse
                                                        </span>

                                                        <small>
                                                            PDF, DOC, DOCX, TXT
                                                            <br />
                                                            Max {MAX_FILES} files
                                                        </small>
                                                    </div>
                                                )}

                                                <div className="document-file-list">
                                                    {uploadedFiles.map(
                                                        (file, index) => (
                                                            <div
                                                                key={`${file.name}-${index}`}
                                                                className="uploaded-file-row"
                                                            >
                                                                <div className="uploaded-file-info">
                                                                    <InsertDriveFileOutlinedIcon />

                                                                    <div>
                                                                        <div className="file-name">
                                                                            {file.name}
                                                                        </div>

                                                                        <div className="file-size">
                                                                            {(
                                                                                file.size /
                                                                                1024 /
                                                                                1024
                                                                            ).toFixed(
                                                                                2
                                                                            )}
                                                                            MB
                                                                        </div>
                                                                    </div>
                                                                </div>

                                                                <CloseIcon
                                                                    className="remove-file-icon"
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        removeFile(
                                                                            index
                                                                        );
                                                                    }}
                                                                />
                                                            </div>
                                                        )
                                                    )}
                                                </div>
                                            </div>

                                            {uploadedFiles.length > 0 && (
                                                <div className="upload-count">
                                                    {uploadedFiles.length} /{" "}
                                                    {MAX_FILES} files uploaded
                                                </div>
                                            )}
                                        </>
                                    )}

                                </div>

                            </div>

                        </div>


                        <div className="input-card">

                            <div className="card-header">
                                <div className="card-icon blue-bg">
                                    <ImageOutlinedIcon />
                                </div>

                                <div>
                                    <h4>Screenshots / Figma URL (Optional)</h4>

                                    <p>
                                        Upload screenshots or provide a Figma design URL
                                    </p>
                                </div>
                            </div>

                            <input
                                id="screenshot-upload"
                                type="file"
                                accept="image/*"
                                multiple
                                hidden
                                onChange={handleScreenshotUpload}
                            />

                            <div className="tab-wrapper">

                                <div className="tab-header">

                                    <button
                                        className={`tab-btn ${activeTab === "screenshots"
                                            ? "active"
                                            : ""
                                            }`}
                                        onClick={() =>
                                            setActiveTab("screenshots")
                                        }
                                    >
                                        Screenshots
                                    </button>

                                    <button
                                        className={`tab-btn ${activeTab === "figma"
                                            ? "active"
                                            : ""
                                            }`}
                                        onClick={() =>
                                            setActiveTab("figma")
                                        }
                                    >
                                        Figma URL
                                    </button>

                                </div>

                                <div className="tab-content">

                                    {/* Screenshot Tab */}
                                    {activeTab === "screenshots" && (
                                        <>
                                            {screenshots.length === 0 ? (
                                                <div
                                                    className="upload-zone"
                                                    onClick={() =>
                                                        document
                                                            .getElementById(
                                                                "screenshot-upload"
                                                            )
                                                            .click()
                                                    }
                                                >
                                                    <div className="file-input">
                                                        <CloudUploadOutlinedIcon
                                                            fontSize="medium"
                                                        />
                                                        <h4>Drag & drop images here</h4>
                                                    </div>
                                                    <p> or click to browse </p>

                                                    <small>Supports .png, .jpg, .jpeg</small>
                                                </div>
                                            ) : (
                                                <>
                                                    {screenshots.length < MAX_SCREENSHOTS && (
                                                        <Button
                                                            size="small"
                                                            variant="outlined"
                                                            onClick={() =>
                                                                document
                                                                    .getElementById("screenshot-upload")
                                                                    .click()
                                                            }
                                                            sx={{ mb: 1 }}
                                                        >
                                                            + Add More
                                                        </Button>
                                                    )}

                                                    <div className="list-container">
                                                        {screenshots.map(
                                                            (
                                                                item,
                                                                index
                                                            ) => (
                                                                <div
                                                                    key={
                                                                        index
                                                                    }
                                                                    className="list-item"
                                                                >
                                                                    <span className="list-text">
                                                                        {
                                                                            item
                                                                                .file
                                                                                .name
                                                                        }
                                                                    </span>

                                                                    <CloseIcon
                                                                        className="remove-icon"
                                                                        onClick={() =>
                                                                            removeScreenshot(
                                                                                index
                                                                            )
                                                                        }
                                                                    />
                                                                </div>
                                                            )
                                                        )}
                                                    </div>
                                                </>
                                            )}
                                        </>
                                    )}

                                    {/* Figma Tab */}
                                    {activeTab === "figma" && (
                                        <>
                                            {!figmaUrl ? (
                                                <>
                                                    <div className="figma-url-section">

                                                        <TextField
                                                            fullWidth
                                                            size="small"
                                                            placeholder="Paste Figma URL"
                                                            value={urlInput}
                                                            onChange={(
                                                                e
                                                            ) =>
                                                                setUrlInput(
                                                                    e
                                                                        .target
                                                                        .value
                                                                )
                                                            }
                                                        />

                                                        <Button
                                                            variant="contained"
                                                            onClick={
                                                                handleAddUrl
                                                            }
                                                        >
                                                            Add
                                                        </Button>

                                                    </div>

                                                    <div className="empty-state">
                                                        No Figma URL added
                                                    </div>
                                                </>
                                            ) : (
                                                <div className="list-item">

                                                    <span className="list-text">
                                                        {figmaUrl}
                                                    </span>

                                                    <CloseIcon
                                                        className="remove-icon"
                                                        onClick={
                                                            removeFigmaUrl
                                                        }
                                                    />

                                                </div>
                                            )}
                                        </>
                                    )}

                                </div>

                            </div>

                            {screenshots.length > 0 && (
                                <div className="upload-count">
                                    {screenshots.length} / {MAX_SCREENSHOTS}
                                    screenshots uploaded
                                </div>
                            )}

                        </div>

                    </div>

                    {/* <div className="reference-content-card">

                    <div className="card-header">
                        <div className="card-icon blue-bg">
                            <DescriptionOutlinedIcon />
                        </div>

                        <div>
                            <h4>Reference Content</h4>
                            <p>
                                Provide an existing Story ID or upload a reference document
                                to help generate better test cases
                            </p>
                        </div>
                    </div>

                    <div className="tab-wrapper">

                        <div className="tab-header">

                            <button
                                className={`tab-btn ${referenceType === "story"
                                        ? "active"
                                        : ""
                                    }`}
                                onClick={() =>
                                    setReferenceType("story")
                                }
                            >
                                Story ID
                            </button>

                            <button
                                className={`tab-btn ${referenceType === "file"
                                        ? "active"
                                        : ""
                                    }`}
                                onClick={() =>
                                    setReferenceType("file")
                                }
                            >
                                Reference File
                            </button>

                        </div>

                        <div className="tab-content">

                            {referenceType === "story" && (

                                <TextField
                                    fullWidth
                                    placeholder="Enter Story ID"
                                    value={referenceStoryId}
                                    onChange={(e) =>
                                        setReferenceStoryId(
                                            e.target.value
                                                .toUpperCase()
                                                .replace(
                                                    /[^A-Z0-9-]/g,
                                                    ""
                                                )
                                        )
                                    }
                                />

                            )}

                            {referenceType === "file" && (

                                <>
                                    {!referenceFile ? (

                                        <div
                                            className="upload-zone"
                                            onClick={() =>
                                                document
                                                    .getElementById(
                                                        "reference-file-upload"
                                                    )
                                                    .click()
                                            }
                                        >
                                            <input
                                                id="reference-file-upload"
                                                type="file"
                                                accept=".pdf,.doc,.docx,.txt,.xlsx"
                                                hidden
                                                onChange={
                                                    handleReferenceFileUpload
                                                }
                                            />

                                            <div className="file-input">
                                                <CloudUploadOutlinedIcon />

                                                <h5>
                                                    Upload reference file
                                                </h5>
                                            </div>

                                            <span>
                                                Click to browse
                                            </span>
                                        </div>

                                    ) : (

                                        <div className="uploaded-file-row">

                                            <div className="uploaded-file-info">

                                                <InsertDriveFileOutlinedIcon />

                                                <div>

                                                    <div className="file-name">
                                                        {referenceFile.name}
                                                    </div>

                                                    <div className="file-size">
                                                        {(
                                                            referenceFile.size /
                                                            1024 /
                                                            1024
                                                        ).toFixed(2)}
                                                        MB
                                                    </div>

                                                </div>

                                            </div>

                                            <CloseIcon
                                                className="remove-file-icon"
                                                onClick={
                                                    removeReferenceFile
                                                }
                                            />

                                        </div>

                                    )}
                                </>
                            )}

                        </div>

                    </div>

                </div> */}

                    <div className="generate-actions">
                        <button
                            className="generate-btn"
                            disabled={
                                isViewMode ||
                                isGenerateDisabled ||
                                isGenerating
                            }
                            onClick={handleGenerateTestCases}
                        >
                            <AutoAwesomeIcon />

                            {jobStatus?.status === "RUNNING"
                                ? `Generating (${jobStatus.progress || 0}%)`
                                : isGenerating
                                    ? "Starting..."
                                    : "Generate Test Cases"}
                        </button>
                    </div>

                </div>
            )}

            {/* Bottom Row */}
            {showBottomPanels && (
                <div className="bottom-panels">
                    {jobStatus && (
                        <div className="activity-card">

                            <div className="activity-header">
                                <AutoAwesomeIcon className="activity-icon" />

                                <div>
                                    <h2>
                                        Progress & Activity
                                        {jobStatus?.status !== "FAILED" &&
                                            jobStatus?.progress >= 0 && (
                                                <span className="progress-percentage">
                                                    {jobStatus.progress}%
                                                </span>
                                            )}
                                    </h2>

                                    <p>
                                        Track the progress of your test case generation
                                    </p>
                                </div>
                            </div>

                            <div className="vertical-timeline">

                                {activityHistory.map((step, index) => {

                                    const isLatest =
                                        index === activityHistory.length - 1 &&
                                        jobStatus?.status !== "COMPLETED" &&
                                        jobStatus?.status !== "FAILED";

                                    const isFailed =
                                        step.status === "FAILED";

                                    return (
                                        <div
                                            key={`${step.status}-${index}`}
                                            className="timeline-row"
                                        >
                                            <div className="timeline-left">

                                                <div
                                                    className={`timeline-circle ${isFailed
                                                        ? "failed"
                                                        : isLatest
                                                            ? "active"
                                                            : "completed"
                                                        }`}
                                                />

                                                {index !==
                                                    activityHistory.length - 1 && (
                                                        <div
                                                            className="timeline-line completed"
                                                        />
                                                    )}

                                            </div>

                                            <div className="timeline-content">

                                                <div className="timeline-main">

                                                    <div>

                                                        <h5>
                                                            {getDisplayMessage(step.message)}
                                                        </h5>

                                                        <span
                                                            style={{
                                                                color:
                                                                    step.status === "FAILED"
                                                                        ? "#dc2626"
                                                                        : undefined
                                                            }}
                                                        >
                                                            {step.status === "FAILED"
                                                                ? "Failed"
                                                                : `${step.progress}% Complete`}
                                                        </span>

                                                    </div>

                                                    <span
                                                        className={`timeline-status ${isFailed
                                                            ? "failed"
                                                            : isLatest
                                                                ? "active"
                                                                : "completed"
                                                            }`}
                                                    >
                                                        {isFailed ? (
                                                            "✕"
                                                        ) : isLatest ? (
                                                            <div className="pulse-dot" />
                                                        ) : (
                                                            "✓"
                                                        )}
                                                    </span>

                                                </div>

                                            </div>

                                        </div>
                                    );
                                })}

                            </div>
                        </div>
                    )}

                    {jobStatus?.status === "FAILED" ? (

                        <div className="generated-card">

                            <h3>Test Case Generation</h3>

                            <div
                                style={{
                                    padding: "20px",
                                    border: "1px solid #fecaca",
                                    background: "#fef2f2",
                                    borderRadius: "10px",
                                    textAlign: "center",
                                }}
                            >
                                <h4
                                    style={{
                                        color: "#dc2626",
                                        marginBottom: "8px",
                                    }}
                                >
                                    Generation Failed
                                </h4>

                                <p
                                    style={{
                                        color: "#6b7280",
                                        margin: 0,
                                    }}
                                >
                                    This workflow did not complete successfully.
                                </p>

                            </div>

                        </div>

                    ) : (

                        <div className="generated-card">

                            <h3>Pulse Generated Test Cases</h3>

                            {!generatedArtifact ? (

                                <div className="generated-file loading-state">

                                    <div className="file-info">

                                        <div className="file-loader">
                                            <div className="loader-circle" />
                                        </div>

                                        <div>

                                            <h5>
                                                Generating test cases...
                                            </h5>

                                            <span>
                                                Pulse is analyzing requirements and creating test cases
                                            </span>

                                        </div>

                                    </div>

                                </div>

                            ) : (

                                <>
                                    <div className="generated-file">

                                        <div className="file-info">

                                            <div className="excel-file-icon">
                                                <InsertDriveFileOutlinedIcon />
                                            </div>

                                            <div>

                                                <h5>
                                                    {generatedArtifact.file_name}
                                                </h5>

                                                <span>
                                                    Excel
                                                </span>

                                            </div>

                                        </div>

                                        <div className="file-actions">

                                            <Button
                                                onClick={handlePushToJira}
                                            >
                                                Push
                                            </Button>

                                        </div>

                                    </div>

                                    <div className="ai-generated-note">

                                        <AutoAwesomeIcon
                                            fontSize="small"
                                        />

                                        <div>

                                            <strong>
                                                Pulse has generated test cases based on your inputs
                                            </strong>

                                        </div>

                                    </div>

                                    <Button
                                        fullWidth
                                        className="download-btn"
                                        startIcon={
                                            <DownloadOutlinedIcon />
                                        }
                                        onClick={handleDownload}
                                    >
                                        Download
                                    </Button>
                                </>
                            )}

                        </div>

                    )}



                </div>
            )}

            <WorkflowPopup
                open={openWorkflowInfo}
                onClose={() => setOpenWorkflowInfo(false)}
                steps={STEP_CONFIG}
            />

        </div>
    );
}