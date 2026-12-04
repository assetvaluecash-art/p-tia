import React, { useRef, useEffect, useState, useMemo } from "react";

import {
    TextField,
    Box,
    Menu,
    MenuItem,
    Tooltip,
    Dialog,
    DialogContent,
    DialogActions,
    Button,
    DialogTitle,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    Paper,
    Switch,
    FormControlLabel,
} from "@mui/material";
import DoneIcon from "@mui/icons-material/Done";
import CloseIcon from "@mui/icons-material/Close";
import InsertDriveFileIcon from "@mui/icons-material/InsertDriveFile";
import StopCircleIcon from "@mui/icons-material/StopCircle";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";

import * as XLSX from "xlsx";
import mammoth from "mammoth";

import add from "../../assets/add.svg";
import chat from "../../assets/chat-gradient.svg";
import promptIcon from "../../assets/prompt-gradient.svg";
import testAgent from "../../assets/test agent-gradient.svg";
import QE from "../../assets/QE-gradient.svg";
import tools from "../../assets/tools.svg";
import pencil from "../../assets/pencil.svg";
import send from "../../assets/arrow-up-gradient.svg";
import edit from "../../assets/edit.svg";
import dots from "../../assets/dots.svg";
import copy from "../../assets/copy.svg";
import knowledge from "../../assets/knowledge.svg";
import thumbsupdown from "../../assets/thumbsupdown.svg";
import { Typography } from "@mui/material";

import "../../css/chat.css";
import CircularProgress from "@mui/material/CircularProgress";

import PulseLoader from "../../common/PulseLoader";

import { ReactSVG } from "react-svg";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeSanitize from "rehype-sanitize";
import { useNavigate } from "react-router-dom";

import { useSelector, useDispatch } from "react-redux";
import {
    setPromptDetails,
    setSessionPrompt,
    clearSessionPrompt,
} from "../Chat AI V2/chatAiSliceV2";
import { recentChat } from "../../common/mitt";
import ToolsMenuV2 from "../Chat AI V2/ChatPopMenuV2/ToolsMenuV2";

import {
    setIsCreateModalOpen,
    fetchDropDownValues,
} from "../Prompt Library/promptsLibrarySlice";
import SavePromptModal from "../Prompt Library/Popup Modal/SavePromptModal";
import saveChatPrompt from "../../assets/saveChatPrompt.svg";
import copyChat from "../../assets/copyChat.svg";
import FeedbackV2 from "../Chat AI V2/ChatPopMenuV2/FeedbackV2";
import {
    evaluateResponse,
    downloadDeepAgentFile,
    fetchPromptsAPI,
    storeReactions,
    fetchDeepAgentSessionDetails,
    fetchMessageE2ETraces
} from "../Chat AI V2/chatServiceV2";
import RagEvalScoreRow from "../Chat AI/RagEvalScoreRow";
import { showAlert } from "../../common/AlertMessage";
import AgenticWorkflow from "../../assets/navbarIcon/Agentic Workflow.svg";
import KnowledgeFabric from "../../assets/navbarIcon/Knowledge Fabric.svg";
import AllFilesUploadModal from "../../common/fileUploadModal";
import getUserDataFromLocalStorage from "../LocalStorage/localStorageService";
import webSocketService from "../../common/webSocketService";
import AnswerInsightsModal from "../Chat AI V2/AnswerInsightsModal";
import { eventBus } from "../../common/mitt";
import ConfidenceTrigger from "../Test Agent/S2D/Evaluation Report/ConfidenceTrigger";
import EvaluationReport from "../Test Agent/S2D/Evaluation Report/EvaluationReport";
import FilePreviewModal from "../../common/FilePreviewModal";

const T = {
    bg: "#F4F5F7",
    surface: "#FFFFFF",
    border: "#E5E7EB",
    border2: "#D1D5DB",
    text: "#111827",
    muted: "#6B7280",
    subtle: "#9CA3AF",
    accent: "#7C3AED",
    accentBg: "#F5F3FF",
    green: "#059669",
    greenBg: "#ECFDF5",
    red: "#DC2626",
    redBg: "#FEF2F2",
    amber: "#D97706",
    amberBg: "#FFFBEB",
    blue: "#2563EB",
    blueBg: "#EFF6FF",
    navy: "#1E1B4B",
};
const FONT = "'DM Sans', system-ui, sans-serif";

const BADGE_TONES = {
    lifecycle: { bg: T.accentBg, color: T.accent },
    planning: { bg: "#fff4d6", color: T.amber },
    tool: { bg: T.blueBg, color: T.blue },
    think: { bg: "#efeaf8", color: "#5b4a8a" },
    retry: { bg: "#ffe8d9", color: "#9a3412" },
};

function badgeTone(evt) {
    if (evt.type === "tool_call" || evt.type === "tool_result") return "tool";
    if (evt.event === "planning") return "planning";
    if (evt.event === "llm_thinking") return "think";
    if (evt.event === "retry") return "retry";
    return "lifecycle";
}

function stepLabel(evt) {
    if (evt.type === "tool_call") return "tool_call";
    if (evt.type === "tool_result") return "tool_result";
    return evt.event || evt.type;
}

function parsePlanLines(detail) {
    if (!detail || !detail.includes("[") || !detail.includes("]")) return null;
    const lines = detail.split("\n").filter(Boolean);
    const parsed = lines
        .map((line) => {
            const m = line.match(/^\[(.)\]\s*(.*)$/);
            return m ? { mark: m[1], text: m[2] } : null;
        })
        .filter(Boolean);
    return parsed.length ? parsed : null;
}

function transformE2ETraceEvents(events) {
    if (!Array.isArray(events) || events.length === 0) return [];

    const startTime = new Date(events[0].created_at).getTime();

    return events
        .filter((e) => ["tool_call", "tool_result", "reasoning_trace"].includes(e.event_type))
        .map((e) => {
            const elapsedSec = ((new Date(e.created_at).getTime() - startTime) / 1000).toFixed(1);
            return {
                ...e.event_data,
                time: `+${elapsedSec}s`,
            };
        });
}

function Badge({ tone, children }) {
    const style = BADGE_TONES[tone] || BADGE_TONES.lifecycle;
    return (
        <span
            style={{
                fontSize: "0.725rem",
                fontWeight: 700,
                letterSpacing: ".04em",
                textTransform: "uppercase",
                padding: "3px 8px",
                borderRadius: 6,
                background: style.bg,
                color: style.color,
                fontFamily: FONT,
                whiteSpace: "nowrap",
            }}
        >
            {children}
        </span>
    );
}

function Pill({ children }) {
    return (
        <span
            style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                padding: "5px 10px",
                borderRadius: 8,
                background: T.bg,
                border: `1px solid ${T.border}`,
                fontSize: "0.7875rem",
                color: T.text,
                fontWeight: 600,
                fontFamily: FONT,
            }}
        >
            {children}
        </span>
    );
}

function TraceStep({ evt }) {
    const tone = badgeTone(evt);
    const label = stepLabel(evt);
    const plan = evt.event === "planning" ? parsePlanLines(evt.detail) : null;

    return (
        <li style={{ position: "relative", padding: "8px 0 12px 8px" }}>
            <span
                style={{
                    position: "absolute",
                    left: -13,
                    top: 14,
                    width: 10,
                    height: 10,
                    borderRadius: "50%",
                    background: "#fff",
                    border: `2px solid ${T.accent}`,
                    boxShadow: `0 0 0 3px ${T.accentBg}`,
                }}
            />

            <div
                style={{
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    gap: 8,
                    marginBottom: 4,
                }}
            >
                <Badge tone={tone}>{label}</Badge>
                {evt.time && (
                    <span
                        style={{
                            marginLeft: "auto",
                            color: T.muted,
                            fontSize: "0.7875rem",
                            fontWeight: 600,
                        }}
                    >
                        {evt.time}
                    </span>
                )}
            </div>

            {evt.type === "tool_call" && (
                <>
                    <p
                        style={{ margin: 0, color: T.text, fontSize: "0.9125rem", fontFamily: FONT }}
                    >
                        {evt.tool}
                    </p>
                    {evt.query && (
                        <div
                            style={{
                                marginTop: 6,
                                fontSize: "0.85rem",
                                color: T.muted,
                                fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                                background: T.bg,
                                borderRadius: 8,
                                padding: "8px 10px",
                                border: `1px dashed ${T.border}`,
                                overflowWrap: "anywhere",
                            }}
                        >
                            {evt.query}
                        </div>
                    )}
                </>
            )}

            {evt.type === "tool_result" && (
                <div
                    style={{ marginTop: 8, display: "flex", flexWrap: "wrap", gap: 8 }}
                >
                    <Pill>{evt.tool}</Pill>
                    <Pill>
                        <b>{evt.chunks}</b>&nbsp;chunks
                    </Pill>
                    <Pill>
                        <b>{evt.paths}</b>&nbsp;paths
                    </Pill>
                </div>
            )}

            {evt.type === "reasoning_trace" && evt.event === "llm_thinking" && (
                <>
                    <p
                        style={{ margin: 0, color: T.text, fontSize: "0.9125rem", fontFamily: FONT }}
                    >
                        Model thoughts
                    </p>
                    <details
                        open
                        style={{
                            marginTop: 8,
                            border: "1px solid #ddd2ef",
                            background: "linear-gradient(180deg, #f8f5fc, #fff)",
                            borderRadius: 10,
                            overflow: "hidden",
                        }}
                    >
                        <summary
                            style={{
                                cursor: "pointer",
                                padding: "9px 12px",
                                fontSize: "0.85rem",
                                fontWeight: 700,
                                color: "#5b4a8a",
                                fontFamily: FONT,
                            }}
                        >
                            Show thinking
                        </summary>
                        <pre
                            style={{
                                margin: 0,
                                padding: 12,
                                whiteSpace: "pre-wrap",
                                fontFamily: FONT,
                                fontSize: "0.85rem",
                                lineHeight: 1.5,
                                color: T.muted,
                                maxHeight: 140,
                                overflow: "auto",
                            }}
                        >
                            {evt.detail}
                        </pre>
                    </details>
                </>
            )}

            {evt.type === "reasoning_trace" &&
                evt.event === "planning" &&
                (plan ? (
                    <>
                        <p
                            style={{
                                margin: 0,
                                color: T.text,
                                fontSize: "0.9125rem",
                                fontFamily: FONT,
                            }}
                        >
                            Updated plan
                        </p>
                        <ul
                            style={{
                                margin: "8px 0 0",
                                padding: "10px 12px",
                                background: "#fffaf0",
                                border: "1px solid #f0e2b8",
                                borderRadius: 10,
                                listStyle: "none",
                                display: "grid",
                                gap: 6,
                            }}
                        >
                            {plan.map((item, i) => (
                                <li
                                    key={i}
                                    style={{
                                        display: "grid",
                                        gridTemplateColumns: "22px 1fr",
                                        gap: 8,
                                        fontSize: "0.85rem",
                                        fontFamily: FONT,
                                        color: item.mark === "x" ? T.muted : T.text,
                                        textDecoration: item.mark === "x" ? "line-through" : "none",
                                    }}
                                >
                                    <span
                                        style={{
                                            fontFamily: "ui-monospace, monospace",
                                            fontWeight: 700,
                                            color: T.amber,
                                        }}
                                    >
                                        [{item.mark}]
                                    </span>
                                    <span>{item.text}</span>
                                </li>
                            ))}
                        </ul>
                    </>
                ) : (
                    <p
                        style={{
                            margin: 0,
                            color: T.muted,
                            fontSize: "0.9125rem",
                            fontFamily: FONT,
                        }}
                    >
                        {evt.detail}
                    </p>
                ))}

            {!["tool_call", "tool_result"].includes(evt.type) &&
                !["llm_thinking", "planning"].includes(evt.event) && (
                    <p
                        style={{
                            margin: 0,
                            color: T.muted,
                            fontSize: "0.9125rem",
                            fontFamily: FONT,
                        }}
                    >
                        {evt.detail || evt.step || ""}
                    </p>
                )}
        </li>
    );
}

function ReasoningTrace({ trace, open, liveStatus, isLive, loading, error, traceLoaded, onToggle, onRetry }) {
    const stepBadgeLabel = loading
        ? "Loading…"
        : traceLoaded
            ? `${trace.length} steps`
            : "Show Steps";

    return (
        <div style={{ marginTop: 14, borderTop: `1px solid ${T.border}`, paddingTop: 12 }}>
            <button type="button" onClick={onToggle} style={{
                width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between",
                gap: 12, background: "transparent", border: 0, padding: "4px 0 8px", cursor: "pointer",
                fontFamily: FONT, color: T.text
            }}>
                <span style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 10, fontWeight: 700, fontSize: "0.9125rem" }}>
                    <span aria-hidden="true">◎</span>
                    Reasoning trace
                    <span style={{
                        display: "inline-flex", alignItems: "center", padding: "4px 10px", borderRadius: 999,
                        background: T.accentBg, color: T.accent, fontSize: "0.7875rem", fontWeight: 700
                    }}>
                        {stepBadgeLabel}
                    </span>
                    {isLive && liveStatus && (
                        <span style={{ color: T.muted, fontWeight: 600, fontSize: "0.85rem" }}>{liveStatus}</span>
                    )}
                </span>
                <span style={{
                    transition: "transform 0.2s ease", color: T.muted, fontSize: "1.35rem",
                    transform: open ? "rotate(180deg)" : "none"
                }}>▾</span>
            </button>

            {open && (
                <div>
                    {loading ? (
                        <div style={{
                            display: "flex", alignItems: "center", gap: 10, padding: "12px 4px",
                            color: T.muted, fontSize: "0.9125rem", fontFamily: FONT
                        }}>
                            <CircularProgress size={14} thickness={5} />
                            Loading reasoning trace…
                        </div>
                    ) : error ? (
                        <div style={{ padding: "12px 4px", fontSize: "0.9125rem", fontFamily: FONT, color: T.red }}>
                            Failed to load reasoning trace.{" "}
                            <span
                                onClick={onRetry}
                                style={{ color: T.accent, fontWeight: 700, cursor: "pointer", textDecoration: "underline" }}
                            >
                                Retry
                            </span>
                        </div>
                    ) : trace.length === 0 ? (
                        <div style={{ padding: "12px 4px", fontSize: "0.9125rem", fontFamily: FONT, color: T.muted }}>
                            No reasoning trace available for this response.
                        </div>
                    ) : (
                        <>
                            <div style={{ position: "relative" }}>
                                <div style={{
                                    position: "absolute", left: 5, top: 6, bottom: 6, width: 2,
                                    background: `linear-gradient(180deg, ${T.accentBg}, ${T.border} 40%, ${T.border})`,
                                    borderRadius: 2
                                }} />
                                <ol style={{ margin: "4px 0 0", padding: "0 0 0 18px", listStyle: "none", position: "relative" }}>
                                    {trace.map((evt, i) => (
                                        <TraceStep key={i} evt={evt} />
                                    ))}
                                </ol>
                            </div>

                            <div style={{
                                display: "flex", flexWrap: "wrap", gap: 8, marginTop: 10, paddingTop: 10,
                                borderTop: `1px dashed ${T.border}`
                            }}>
                                <span style={{ fontSize: "0.725rem", color: T.muted, fontWeight: 600, fontFamily: FONT }}>
                                    Reasoning Legends:
                                </span>
                                <Badge tone="lifecycle">reasoning_trace</Badge>
                                <Badge tone="planning">planning</Badge>
                                <Badge tone="tool">tool_call / tool_result</Badge>
                                <Badge tone="think">llm_thinking</Badge>
                            </div>
                        </>
                    )}
                </div>
            )}
        </div>
    );
}

function JsonTable({ data }) {
    if (!Array.isArray(data) || data.length === 0) {
        return <pre>{JSON.stringify(data, null, 2)}</pre>;
    }

    const columns = Object.keys(data[0]);

    return (
        <div
            style={{
                maxWidth: "100%",
                overflowX: "auto",
                overflowY: "hidden",
                border: `1px solid ${T.border}`,
                borderRadius: "10px",
                background: T.surface,
                fontFamily: FONT,
            }}
        >
            <table
                style={{
                    borderCollapse: "collapse",
                    minWidth: "800px",
                    width: "max-content",
                    fontSize: "0.9125rem",
                    fontFamily: FONT,
                }}
            >
                <thead>
                    <tr>
                        {columns.map((col) => (
                            <th
                                key={col}
                                style={{
                                    borderBottom: `1px solid ${T.border}`,
                                    padding: "9px 10px",
                                    background: T.bg,
                                    color: T.muted,
                                    fontWeight: 700,
                                    fontSize: "0.7875rem",
                                    letterSpacing: ".5px",
                                    whiteSpace: "nowrap",
                                    position: "sticky",
                                    top: 0,
                                    zIndex: 1,
                                }}
                            >
                                {col.toUpperCase()}
                            </th>
                        ))}
                    </tr>
                </thead>

                <tbody>
                    {data.map((row, i) => (
                        <tr key={i}>
                            {columns.map((col) => (
                                <td
                                    key={col}
                                    style={{
                                        borderBottom: `1px solid ${T.border}`,
                                        padding: "9px 10px",
                                        fontSize: "0.85rem",
                                        color: T.text,
                                        whiteSpace: "nowrap",
                                    }}
                                >
                                    {row[col] ?? "-"}
                                </td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

const CARD_CONFIG = [
    {
        icon: AgenticWorkflow,
        route: "/agent-workflow",
        heading: "Agentic Workflows",
        intro: "Automated, Intelligent Task Orchestration",
        description:
            "Run coordinated, autonomous QE workflows where specialized agents interpret requirements and generate test-ready, traceable quality assets using domain and risk intelligence.",
    },
    {
        icon: testAgent,
        route: "/test-agent",
        heading: "Agents",
        intro: "Launch AI Test Agent Buddies",
        description:
            "Trigger AI agents that reason, act, and iterate to perform testing task across the testing lifecycle for banking applications.",
    },
    {
        icon: promptIcon,
        route: "/promptLibrary",
        heading: "Presets",
        intro: "Test smarter. Just prompt it",
        description:
            "Browse and reuse curated, banking-specific prompts designed for various software testing activities.",
    },
    {
        icon: knowledge,
        route: "/dashboard",
        heading: "Observability",
        intro: "Real-Time Insights Dashboard",
        description:
            "Dashboard for Platform adoption  & Value metrics aliged to Otel.",
    },
    {
        icon: QE,
        route: "/qe-playbook",
        heading: "Playbook",
        intro: "Your QA Compass, End-to-End",
        description:
            "Access step‑by‑step guides that help you understand and efficiently use Test Agents.",
    },
    {
        icon: KnowledgeFabric,
        route: "/ingestion-console",
        heading: "Knowledge Fabric",
        intro: "Define domains and knowledge types, and ingest data.",
        description: "Define domains and knowledge types, and ingest data.",
    },
];

export default function ChatCompV3({
    parentWidth,
    totalLayout,
    chatHistory,
    sessionId,
    onSessionUpdate,
}) {
    const WS_BASE_URL_DEEP_AGENT = import.meta.env
        .VITE_STREAM_V2_WS_BASE_URL_DEEP_AGENT;

    const navigate = useNavigate();
    const dispatch = useDispatch();

    const inputRef = useRef(null);
    const currentSessionRef = useRef(sessionId);
    const bottomRef = useRef(null);
    const activeRequestIdRef = useRef(null);
    const fileInputRef = useRef(null);
    const didRunFirst = useRef(false);
    const sessionIdRef = useRef(sessionId);
    const lastEmittedSessionIdRef = useRef(null);
    const lastEmittedTitleRef = useRef(null);
    const startedTitleRef = useRef(null);
    const skipNextHistoryFetchRef = useRef(false);
    const skipScrollRef = useRef(false);

    const [prompt, setPrompt] = useState("");
    const [inputHeight, setInputHeight] = useState(0);
    const [chats, setChats] = useState([]);
    const [loading, setLoading] = useState(false);
    const [editIndex, setEditingIndex] = useState(null);
    const [editedText, setEditedText] = useState("");
    const [session_id, setsession_id] = useState(null);
    const [copied, setCopied] = useState(false);
    const [uploadedFile, setUploadedFile] = useState([]);
    const [userName, setUserName] = useState("");
    const [openFeedbackModal, setFeedbackModal] = useState({});

    const [isNewChatFlow, setIsNewChatFlow] = useState(false);

    const test = useSelector((state) => state.chatAiDetailsV2);

    const [handleMenuAnchorEl, setHandleMenuAnchorEl] = useState(null);
    const [savePromptIndex, setSavePromptIndex] = useState(0);

    const { isCreateModalOpen } = useSelector((state) => state.promptsManager);
    const {
        open,
        visibility,
        title,
        testingPhase,
        testingType,
        persona,
        desc,
        tags,
        heading,
        status,
        promptId,
    } = isCreateModalOpen;
    const [evaluatingChatId, setEvaluatingChatId] = useState(null);
    const [openFileUpload, setOpenFileUpload] = useState(false);
    const [reportOpen, setReportOpen] = useState(false);
    const [reportData, setReportData] = useState();

    const [filePreview, setFilePreview] = useState({
        open: false,
        file: null,
        url: null,
        type: null,
        content: null,
    });

    const [remoteFilePreview, setRemoteFilePreview] = useState({
        open: false,
        file: null
    });

    const allowedPaths = JSON.parse(
        sessionStorage.getItem("userMenus") || "[]",
    ).map((m) => m.path);

    const filteredCards = useMemo(() => {
        const allowedPaths = JSON.parse(
            sessionStorage.getItem("userMenus") || "[]",
        ).map((m) => m.path);
        return CARD_CONFIG.filter((card) => allowedPaths.includes(card.route));
    }, []); 

    useEffect(() => {
        eventBus.on("NewChat", handleNewChat);
        return () => eventBus.off("NewChat", handleNewChat);
    }, []);

    useEffect(() => {
        sessionIdRef.current = sessionId;
    }, [sessionId]);

    useEffect(() => {
        // if (didRunFirst.current) return;
        if (test.startPrompt) {
            setPrompt(test.promptValue);
            dispatch(setPromptDetails({ startPrompt: false, promptValue: "" }));
        }
        didRunFirst.current = true;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [test.startPrompt]);

    useEffect(() => {
        if (skipScrollRef.current) {
            skipScrollRef.current = false;
            return;
        }
        if (bottomRef.current) {
            bottomRef.current.scrollIntoView({ behavior: "auto", block: "end" });
        }
    }, [chats]);

    useEffect(() => {
        setInputHeight(inputRef.current?.offsetHeight + 50 || 100);
    }, []);

    useEffect(() => {
        setUserName(
            localStorage.getItem("userFName") +
            " " +
            localStorage.getItem("userLName"),
        );

        if (!sessionId) {
            setChats([]);
            return;
        }

        setIsNewChatFlow(false);

        if (skipNextHistoryFetchRef.current) {
            skipNextHistoryFetchRef.current = false;
            return;
        }

        let cancelled = false;

        fetchDeepAgentSessionDetails(sessionId)
            .then((data) => {
                if (cancelled) return;
                const transformedMessages = (data.messages || []).flatMap((m) => {
                    const uploadedFile = m.uploaded_file_name
                        ? [
                            {
                                name: m.uploaded_file_name,
                                path: m.uploaded_file_id,
                                session_id: m.session_id,
                            },
                        ]
                        : [];

                    const downloadedFile = m.generated_file_name
                        ? {
                            id: m.generated_file_id,
                            name: m.generated_file_name,
                            path: `/api/v1/files/${m.generated_file_id}`,
                            session_id: m.session_id,
                        }
                        : null;

                    const hasEvalData =
                        m.eval_result !== null && m.eval_result !== undefined;

                    return [
                        {
                            id: m.message_id,
                            sentByMe: true,
                            msg: m.query,
                            showLable: false,
                            generateResponse: false,
                            reaction_score: 0,
                            file: uploadedFile,
                        },
                        {
                            id: m.message_id,
                            sentByMe: false,
                            msg: m.response,
                            showLable: true,
                            generateResponse: false,
                            reaction_score: m.reaction_score || 0,
                            file: downloadedFile,
                            evalData: hasEvalData ? m.eval_result : null,
                            retrieval_data: {
                                reranked_chunks: m.reranked_chunks || [],
                                reranked_paths: m.reranked_paths || [],
                            },
                            trace: [],
                            traceOpen: false,
                            traceLoaded: false,
                            traceLoading: false,
                            traceLoadError: false,
                        },
                    ];
                });

                setChats(transformedMessages);
            })
            .catch((err) => console.error("Failed to fetch session details:", err));

        return () => {
            cancelled = true;
        };
    }, [sessionId]);

    useEffect(() => {
        setsession_id(sessionId || null);
        currentSessionRef.current = sessionId || null;
    }, [sessionId]);

    useEffect(() => {
        setEditingIndex(null);
        setEditedText("");
    }, [sessionId]);

    const handleNewChat = () => {
        activeRequestIdRef.current = null;

        webSocketService.clearListeners();
        webSocketService.disconnect();

        setLoading(false);
        setPrompt("");
        setUploadedFile([]);
        setChats([]);
        setPromptList([]);

        setsession_id(null);
        currentSessionRef.current = null;
        startedTitleRef.current = null;

        setEditingIndex(null);
        setEditedText("");

        setIsNewChatFlow(true);

        dispatch(setSessionPrompt({ sessionId: sessionId, value: "" }));
        dispatch(setPromptDetails({ startPrompt: false, promptValue: "" }));
        dispatch(clearSessionPrompt());
    };

    const handleCopy = (msg) => {
        navigator.clipboard.writeText(msg).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
        });
    };

    const handleFileClick = () => {
        // fileInputRef.current.click();
        setOpenFileUpload(true);
    };

    const previewTxt = async (blob) => {
        return await blob.text();
    };

    const previewDocx = async (blob) => {
        const arrayBuffer = await blob.arrayBuffer();

        const result = await mammoth.convertToHtml({
            arrayBuffer,
        });

        return result.value;
    };

    const previewExcel = async (blob) => {
        const arrayBuffer = await blob.arrayBuffer();

        const workbook = XLSX.read(arrayBuffer, {
            type: "array",
        });

        const sheet = workbook.Sheets[workbook.SheetNames[0]];

        return XLSX.utils.sheet_to_json(sheet, {
            header: 1,
        });
    };

    const handleChatFileClick = (file) => {
        const ext = file.name?.split('.').pop()?.toLowerCase();

        if (ext === 'pptx' || ext === 'md' || ext === 'markdown') {
            setRemoteFilePreview({ open: true, file });
            return;
        }

        handleFilePreview(file);
    };

    const handleFilePreview = async (file) => {
        try {
            const blob = await downloadDeepAgentFile({
                fileId: file.id,
                filePath: file.path,
            });

            const ext = file.name.split(".").pop()?.toLowerCase();

            if (ext === "pdf") {
                setFilePreview({
                    open: true,
                    type: "pdf",
                    url: URL.createObjectURL(blob),
                    file,
                    blob,
                });
            } else if (ext === "txt") {
                const textContent = await previewTxt(blob);

                setFilePreview({
                    open: true,
                    type: "txt",
                    content: textContent,
                    file,
                    blob,
                });
            } else if (ext === "docx") {
                const html = await previewDocx(blob);

                setFilePreview({
                    open: true,
                    type: "docx",
                    content: html,
                    file,
                    blob,
                });
            } else if (ext === "xlsx") {
                const data = await previewExcel(blob);

                setFilePreview({
                    open: true,
                    type: "xlsx",
                    content: data,
                    file,
                    blob,
                });
            }
        } catch (error) {
            console.error(error);
        }
    };

    const handleMenu = (event, index) => {
        setSavePromptIndex(index);
        setHandleMenuAnchorEl(event.currentTarget);
    };

    const handleMenuClose = () => {
        setHandleMenuAnchorEl(null);
    };

    const savePrompt = () => {
        const desc = chats[savePromptIndex]?.msg ?? "";
        setHandleMenuAnchorEl(null);
        openSaveModal(desc);
    };

    const openSaveModal = (desc) => {
        // Load Prompt Library dropdown options so the save popup is usable from chat
        dispatch(fetchDropDownValues("TestingPhase"));
        dispatch(fetchDropDownValues("TestingType"));
        dispatch(fetchDropDownValues("Persona"));

        dispatch(
            setIsCreateModalOpen({
                open: true,
                visibility: "",
                title: "",
                testingType: "",
                testingPhase: "",
                persona: "",
                desc: desc,
                tags: [],
                heading: "Save to My prompts",
                status: "",
                promptId: "",
            }),
        );
    };

    const handleMenuCopy = () => {
        const msg = chats[savePromptIndex]?.msg ?? "";
        handleCopy(msg);
        handleMenuClose();
    };

    const [insightModal, setInsightModal] = useState({
        open: false,
        data: null,
    });

    const MAX_FILES = 5;
    const MAX_SIZE = 5 * 1024 * 1024;

    const handleFileChange = async (files) => {
        setOpenFileUpload(false);

        const validFiles = files.filter((file) => {
            if (file.size > MAX_SIZE) {
                showAlert(`${file.name} exceeds 5MB`, "error");
                return false;
            }
            return true;
        });

        setUploadedFile((prev) => {
            const merged = [...prev, ...validFiles].slice(0, MAX_FILES);
            return merged;
        });
    };

    const handleRemoveFile = (indexToRemove) => {
        setUploadedFile((prev) =>
            prev.filter((_, index) => index !== indexToRemove),
        );
    };

    const submit = (e) => {
        const height = inputRef.current.offsetHeight;
        setInputHeight(height + 50);
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            submitPrompt(e.target.value);
        }
    };

    const [promptList, setPromptList] = useState([]);

    const fetchPrompts = async () => {
        try {
            const data = await fetchPromptsAPI();
            setPromptList(data);
        } catch (error) {
            console.error("Failed to fetch prompts:", error);
        }
    };

    const handlePromptClick = (desc) => {
        setPrompt(desc);
        setPromptList([]);
    };

    const convertFilesToBase64 = async (files) => {
        const promises = files.map((file) => {
            return new Promise((resolve, reject) => {
                const reader = new FileReader();

                reader.readAsDataURL(file);

                reader.onload = () =>
                    resolve({
                        name: file.name,
                        content: reader.result.split(",")[1],
                        mime_type: file.type || "application/octet-stream",
                    });

                reader.onerror = reject;
            });
        });

        return Promise.all(promises);
    };

    async function submitPrompt(value, isEdit = false) {
        if ((!value.trim() && uploadedFile.length === 0) || loading) return;
        setLoading(true);

        const { authToken } = getUserDataFromLocalStorage();

        const requestId = Date.now();
        activeRequestIdRef.current = requestId;
        const requestStartTime = Date.now();

        const isFirstMessage = !session_id;

        const base64Files = await convertFilesToBase64(uploadedFile);

        if (!isEdit) {
            setChats((prev) => [
                ...prev,
                {
                    id: "",
                    sentByMe: true,
                    msg: value.trim(),
                    showLable: false,
                    file: uploadedFile,
                    generateResponse: false,
                    reaction_score: 0,
                    isEditedPrompt: isEdit,
                },
                {
                    id: "",
                    sentByMe: false,
                    msg: "",
                    showLable: false,
                    generateResponse: true,
                    reaction_score: 0,
                    trace: [],
                    traceOpen: false,
                    traceLoaded: true,     
                    traceLoading: false,
                    traceLoadError: false,
                    liveStatus: "Reasoning…",
                },
            ]);
        }

        setPrompt("");
        setUploadedFile([]);
        dispatch(setSessionPrompt({ sessionId: sessionId, value: "" }));

        webSocketService.clearListeners();
        webSocketService.disconnect();

        webSocketService.connect(`${WS_BASE_URL_DEEP_AGENT}/conversations/v3/chat`);

        webSocketService.on("open", () => {
            const payload = {
                nlp_query: value,
                streaming: true,
                session_id: session_id || undefined,
                authorization: `Bearer ${authToken}`,
            };

            if (base64Files.length > 0) {
                payload.file = base64Files[0].content;
                payload.file_name = base64Files[0].name;
            }

            console.log("WS PAYLOAD:", payload);
            webSocketService.send(payload);
        });

        webSocketService.on("message", (data) => {
            if (
                !activeRequestIdRef.current ||
                activeRequestIdRef.current !== requestId
            ) {
                return;
            }

            if (data.type === "started") {
                if (data.session_title) {
                    startedTitleRef.current = data.session_title;
                }

                if (!session_id && data.session_id) {
                    setsession_id(data.session_id);
                    currentSessionRef.current = data.session_id;
                    skipNextHistoryFetchRef.current = true;

                    onSessionUpdate?.({
                        id: data.session_id,
                        title: data.session_title,
                    });

                    if (lastEmittedSessionIdRef.current !== data.session_id) {
                        recentChat.emit("recentChat", true);
                        lastEmittedSessionIdRef.current = data.session_id;
                    }
                }
                return;
            }
            if (
                data.type === "thinking" ||
                data.type === "tool_call" ||
                data.type === "tool_result" ||
                data.type === "reasoning_trace"
            ) {
                const elapsedLabel = `+${((Date.now() - requestStartTime) / 1000).toFixed(1)}s`;

                setChats((prev) => {
                    if (!prev.length) return prev;
                    const updated = [...prev];
                    const lastIndex = updated.length - 1;
                    if (!updated[lastIndex]) return prev;

                    let thinkingStep = updated[lastIndex].thinkingStep || "";
                    let liveStatus = updated[lastIndex].liveStatus || "";
                    let trace = updated[lastIndex].trace || [];

                    thinkingStep = data?.step || data?.detail;
                    if (data.type === "thinking") {
                        liveStatus = data.step;
                    } else {
                        trace = [...trace, { ...data, time: elapsedLabel }];

                        if (data.type === "tool_call") {
                            liveStatus = data.tool;
                        } else if (data.detail) {
                            liveStatus = data.detail.split("\n")[0].slice(0, 60);
                        }
                    }

                    updated[lastIndex] = {
                        ...updated[lastIndex],
                        thinkingStep,
                        liveStatus,
                        trace,
                        traceOpen: updated[lastIndex].traceOpen ?? false,
                    };
                    return updated;
                });
                return;
            }

            if (data.type === "chunk") {
                if (!activeRequestIdRef.current) return;

                setChats((prev) => {
                    if (!prev.length) return prev;

                    const updated = [...prev];
                    const lastIndex = updated.length - 1;

                    if (!updated[lastIndex]) return prev;

                    updated[lastIndex] = {
                        ...updated[lastIndex],
                        msg: (updated[lastIndex].msg || "") + data.chunk,
                        generateResponse: false,
                    };

                    return updated;
                });
            }

            if (data.type === "done") {
                if (!activeRequestIdRef.current) return;
                const finalTitle = data.session_title || startedTitleRef.current || "";

                const filePath = data.file?.path;
                const fileName = data.file?.name;

                setChats((prev) => {
                    const updated = [...prev];
                    const lastIndex = updated.length - 1;

                    updated[lastIndex] = {
                        ...updated[lastIndex],
                        generateResponse: false,
                        showLable: true,
                        retrieval: data.retrieval_data,
                        title: finalTitle,
                        id: data.message_id,
                        liveStatus: "Done",
                        file: filePath
                            ? {
                                id: data.file.id,
                                name: data.file.name,
                                path: data.file.path,
                                mime_type: data.file.mime_type,
                                size: data.file.size,
                                session_id: data.session_id,
                            }
                            : null,
                    };

                    return updated;
                });

                if (finalTitle) {
                    onSessionUpdate?.({
                        id: currentSessionRef.current,
                        title: finalTitle,
                    });
                }

                if (lastEmittedTitleRef.current !== finalTitle) {
                    recentChat.emit("recentChat", true);
                    lastEmittedTitleRef.current = finalTitle;
                }

                setLoading(false);
                activeRequestIdRef.current = null;
                webSocketService.disconnect();
            }
            if (data.type === "result" && data.status_code !== 200) {
                if (!activeRequestIdRef.current) return;

                const errorMsg = data?.data?.error || "Something went wrong";

                setChats((prev) => {
                    const updated = [...prev];
                    const lastIndex = updated.length - 1;

                    if (!updated[lastIndex]) return prev;

                    updated[lastIndex] = {
                        ...updated[lastIndex],
                        msg: errorMsg,
                        generateResponse: false,
                        showLable: true,
                    };

                    return updated;
                });

                setLoading(false);
                activeRequestIdRef.current = null;
                webSocketService.disconnect();

                return;
            }
            if (data.type === "error") {
                handleSocketError(data.message || "Something went wrong");
            }
        });

        webSocketService.on("error", () => {
            if (!activeRequestIdRef.current) return;
            handleSocketError("WebSocket connection error");
        });
        webSocketService.on("close", () => {
            if (!activeRequestIdRef.current) return;

            setChats((prev) =>
                prev.map((chat) =>
                    chat.generateResponse ? { ...chat, generateResponse: false } : chat,
                ),
            );

            setLoading(false);
        });
    }

    const handleEditSubmit = (index) => {
        const updatedText = editedText.trim();
        if (!updatedText) return;
        setChats((prev) => [
            ...prev,
            {
                id: "",
                sentByMe: true,
                msg: updatedText,
                showLable: false,
                file: [],
                generateResponse: false,
                reaction_score: 0,
                isEditedPrompt: true,
            },
            {
                id: "",
                sentByMe: false,
                msg: "",
                showLable: false,
                generateResponse: true,
                reaction_score: 0,
                trace: [],
                traceOpen: false,
                traceLoaded: true,
                traceLoading: false,
                traceLoadError: false,
                liveStatus: "Reasoning…",
            },
        ]);

        setEditingIndex(null);
        setEditedText("");

        submitPrompt(updatedText, true);
    };

    const handleSocketError = (message) => {
        webSocketService.disconnect();

        setChats((prev) => {
            const updated = [...prev];
            const lastIndex = updated.length - 1;

            if (lastIndex >= 0 && !updated[lastIndex].sentByMe) {
                updated[lastIndex] = {
                    ...updated[lastIndex],
                    generateResponse: false,
                    error: true,
                    errorMsg: message,
                    showLable: false,
                };
            }

            return updated;
        });

        setLoading(false);
        setPrompt("");
        setUploadedFile([]);
        activeRequestIdRef.current = null;
    };

    const cancelChatStream = () => {
        activeRequestIdRef.current = null;

        webSocketService.disconnect();

        setLoading(false);

        setPrompt("");
        setUploadedFile([]);

        setChats((prev) =>
            prev.map((chat) => ({
                ...chat,
                generateResponse: false,
            })),
        );
    };

    const handleDrop = (e) => {
        e.preventDefault();
        const data = e.dataTransfer.getData("text/plain");
        dispatch(setPromptDetails({ startPrompt: true, promptValue: data }));
    };

    const handleDragOver = (e) => {
        e.preventDefault();
    };

    const handleReactions = (id, action, index, comment, reason) => {
        let obj = {
            id: id,
            reaction: action,
            feedback: reason,
            comment: comment,
        };
        storeReactions(obj)
            .then(() => {
                skipScrollRef.current = true;
                setChats((prevChats) => {
                    const updatedChats = [...prevChats];
                    updatedChats[index] = {
                        ...updatedChats[index],
                        reaction_score: action,
                    };
                    return updatedChats;
                });
            })
            .catch((err) => {
                console.error("Error fetching users:", err);
            });
    };

    const setChatTraceState = (messageId, patch) => {
        setChats((prev) =>
            prev.map((c) =>
                c.id === messageId && c.sentByMe === false ? { ...c, ...patch } : c
            )
        );
    };

    const loadMessageTrace = async (messageId) => {
        skipScrollRef.current = true;
        setChatTraceState(messageId, { traceLoading: true, traceLoadError: false });

        try {
            const data = await fetchMessageE2ETraces(messageId);
            const transformedTrace = transformE2ETraceEvents(data.events || []);

            skipScrollRef.current = true;
            setChatTraceState(messageId, {
                trace: transformedTrace,
                traceLoaded: true,
                traceLoading: false,
            });
        } catch (err) {
            console.error("Failed to fetch message trace:", err);
            skipScrollRef.current = true;
            setChatTraceState(messageId, {
                traceLoading: false,
                traceLoadError: true,
            });
        }
    };

    const toggleTraceOpen = (index) => {
        skipScrollRef.current = true;

        const current = chats[index];
        if (!current) return;

        const willOpen = !current.traceOpen;

        setChats((prev) => {
            const updated = [...prev];
            if (!updated[index]) return prev;
            updated[index] = { ...updated[index], traceOpen: willOpen };
            return updated;
        });
        if (willOpen && !current.traceLoaded && !current.traceLoading && current.id) {
            loadMessageTrace(current.id);
        }
    };

    const handleThumbsdown = (id, action, index) => {
        setFeedbackModal({
            open: true,
            id,
            action,
            index,
        });
    };

    const handleFeedbackClose = (feedback) => {
        setFeedbackModal((prev) => ({ ...prev, open: false }));
        if (feedback) {
            let obj = {
                id: openFeedbackModal.id,
                action: openFeedbackModal.action,
                index: openFeedbackModal.index,
                ...feedback,
            };
            handleReactions(obj.id, obj.action, obj.index, obj.comment, obj.reason);
        }
    };

    const handleEvaluateClick = async (chatId) => {
        try {
            setEvaluatingChatId(chatId);

            const result = await evaluateResponse({ chatId, deepAgentflag: true });

            updateEvalData(chatId, normalizeEvalData(result));
            console.log("Evaluation result:", result);
            showAlert("Eval Succeeded", "success");
        } catch (err) {
            console.error("Evaluation failed:", err);
            showAlert("Eval Failed", "error");
        } finally {
            setEvaluatingChatId(null);
        }
    };

    const normalizeEvalData = (data) => ({
        faithfulness_score: Number(data.faithfulness_score),
        relevancy_score: Number(data.relevancy_score),
        ragas_context_precision: Number(data.ragas_context_precision),
        ragas_context_recall: Number(data.ragas_context_recall),
        overall_score: Number(data.overall_score),
        timestamp: data.timestamp,
        context_count: data.context_count || 0,
    });

    const updateEvalData = (chatId, evalData) => {
        setChats((prev) =>
            prev.map((chat) =>
                chat.id === chatId && chat.sentByMe === false
                    ? { ...chat, evalData }
                    : chat,
            ),
        );
    };

    const isJSON = (str) => {
        try {
            const parsed = JSON.parse(str);
            return Array.isArray(parsed) || typeof parsed === "object";
        } catch {
            return false;
        }
    };
    
    const renderComposer = (centered) => (
        <div
            className={centered ? "" : "chat-box mt-2"}
            style={
                centered
                    ? {
                        width: "100%",
                        maxWidth: totalLayout == 1 ? "900px" : `${parentWidth}px`,
                    }
                    : totalLayout == 1
                        ? { maxWidth: "900px" }
                        : { maxWidth: `${parentWidth}px` }
            }
        >
            <div>
                <div className="pt-2 pb-4 bg-white d-flex justify-content-center">
                    <div
                        className="gradientBorder"
                        style={{ width: "100%", maxWidth: "950px" }}
                    >
                        <Box
                            ref={inputRef}
                            sx={{
                                borderRadius: "20px",
                                width: "100%",
                                backgroundColor: "#fff",
                                padding: "15px 10px",
                            }}
                        >
                            <div className="d-flex" style={{ gap: "10px" }}>
                                {uploadedFile.length > 0 &&
                                    uploadedFile.map((file, index) => (
                                        <Tooltip
                                            title={file.name}
                                            arrow
                                            placement="top"
                                            componentsProps={{
                                                tooltip: { sx: { fontSize: "0.725rem" } },
                                            }}
                                            key={index}
                                        >
                                            <Box
                                                sx={{
                                                    padding: "8px",
                                                    border: `1px solid ${T.border}`,
                                                    borderRadius: "8px",
                                                    display: "flex",
                                                    alignItems: "center",
                                                    gap: "6px",
                                                    backgroundColor: T.bg,
                                                    width: "150px",
                                                    overflow: "hidden",
                                                    textOverflow: "ellipsis",
                                                    whiteSpace: "nowrap",
                                                    fontFamily: FONT,
                                                }}
                                            >
                                                {uploadedFile.length < 8 && (
                                                    <InsertDriveFileIcon fontSize="small" />
                                                )}
                                                <div
                                                    style={{
                                                        flex: 1,
                                                        overflow: "hidden",
                                                        textOverflow: "ellipsis",
                                                        whiteSpace: "nowrap",
                                                    }}
                                                >
                                                    {file.name}
                                                </div>
                                                <CloseIcon
                                                    className="cursor-pointer"
                                                    fontSize="small"
                                                    onClick={() => handleRemoveFile(index)}
                                                />
                                            </Box>
                                        </Tooltip>
                                    ))}
                            </div>

                            {promptList.length > 0 && (
                                <Box
                                    sx={{
                                        mb: 2,
                                        p: 2,
                                        border: `1px solid ${T.border}`,
                                        borderRadius: "10px",
                                        backgroundColor: T.bg,
                                    }}
                                >
                                    <Typography
                                        variant="subtitle1"
                                        sx={{
                                            mb: 1,
                                            fontFamily: FONT,
                                            fontWeight: 700,
                                            color: T.text,
                                        }}
                                    >
                                        Prompt Suggestions:
                                    </Typography>
                                    <ul style={{ paddingLeft: "20px" }}>
                                        {promptList.map((item, index) => (
                                            <li
                                                key={index}
                                                style={{
                                                    marginBottom: "8px",
                                                    cursor: "pointer",
                                                    color: T.accent,
                                                    fontFamily: FONT,
                                                }}
                                                onClick={() => handlePromptClick(item.desc)}
                                            >
                                                {item.title}
                                            </li>
                                        ))}
                                    </ul>
                                </Box>
                            )}

                            <TextField
                                onDrop={handleDrop}
                                onDragOver={handleDragOver}
                                variant="standard"
                                placeholder="Ask anything"
                                fullWidth
                                value={prompt}
                                multiline
                                maxRows={4}
                                onChange={(e) => {
                                    const value = e.target.value;
                                    setPrompt(value);
                                    dispatch(
                                        setSessionPrompt({ sessionId: sessionId, value: value }),
                                    );
                                    if (value.trim() === "//" && promptList.length === 0) {
                                        fetchPrompts();
                                    } else {
                                        setPromptList([]);
                                    }
                                }}
                                onKeyDown={submit}
                                InputProps={{ disableUnderline: true }}
                                sx={{ marginBottom: "15px" }}
                            />
                            <Box
                                sx={{
                                    display: "flex",
                                    alignItems: "justify",
                                    justifyContent: "space-between",
                                }}
                            >
                                <div
                                    className="d-flex align-items-center"
                                    style={{ gap: "12px" }}
                                >
                                    <img
                                        className="toolsIcon cursor-pointer"
                                        src={add}
                                        onClick={handleFileClick}
                                    />
                                    <ToolsMenuV2
                                        tools={tools}
                                        closeModal={test.startPrompt}
                                        source="/chatDeepResearch"
                                    />
                                    <input
                                        type="file"
                                        multiple
                                        ref={fileInputRef}
                                        style={{ display: "none" }}
                                        onChange={handleFileChange}
                                    />
                                </div>
                                <div className="d-flex gap-2">
                                    <img className="toolsIcon cursor-pointer me-2" src={pencil} />
                                    {loading && activeRequestIdRef.current ? (
                                        <StopCircleIcon
                                            className="cursor-pointer"
                                            sx={{ fontSize: "1.6rem" }}
                                            onClick={cancelChatStream}
                                        />
                                    ) : (
                                        <img
                                            className="toolsIcon"
                                            src={send}
                                            style={{
                                                cursor:
                                                    !prompt.trim() && uploadedFile.length === 0
                                                        ? "not-allowed"
                                                        : "pointer",
                                                opacity:
                                                    !prompt.trim() && uploadedFile.length === 0 ? 0.4 : 1,
                                                pointerEvents:
                                                    !prompt.trim() && uploadedFile.length === 0
                                                        ? "none"
                                                        : "auto",
                                            }}
                                            onClick={() => submitPrompt(prompt)}
                                        />
                                    )}
                                </div>
                            </Box>
                        </Box>
                    </div>
                </div>
            </div>
        </div>
    );

    return (
        <div className="chatComponent" style={{ fontFamily: FONT }}>
            {chats.length == 0 ? (
                isNewChatFlow ? (
                    <div
                        style={{
                            height: "calc(100vh - 120px)",
                            display: "flex",
                            flexDirection: "column",
                            alignItems: "center",
                            justifyContent: "center",
                        }}
                    >
                        <div
                            className="title mb-4"
                            style={totalLayout > 1 ? { fontSize: "1.225rem" } : {}}
                        >
                            Hi <b>{userName}</b>, where should we begin?
                        </div>
                        {renderComposer(true)}
                    </div>
                ) : (
                    <div
                        style={{
                            height: `calc(100vh - ${inputHeight}px - 120px)`,
                            placeContent: "center",
                        }}
                    >
                        <div
                            className="title mb-2 mt-4"
                            style={
                                totalLayout > 1
                                    ? { fontSize: "1.225rem", marginLeft: "6%" }
                                    : { marginLeft: "6%" }
                            }
                        >
                            Hi <b>{userName}</b>, where should we begin?
                        </div>
                        <div
                            className="introduction mt-4"
                            style={
                                totalLayout > 1 ? { paddingBottom: inputHeight + "px" } : {}
                            }
                        >
                            <div className="d-flex flex-wrap">
                                {filteredCards.map((card, index) => (
                                    <Tooltip
                                        key={index}
                                        title={card.description}
                                        arrow
                                        placement="bottom"
                                        componentsProps={{
                                            tooltip: {
                                                sx: {
                                                    fontSize: "0.7875rem",
                                                    lineHeight: 1.4,
                                                    maxWidth: 280,
                                                },
                                            },
                                        }}
                                        PopperProps={{
                                            modifiers: [
                                                {
                                                    name: "offset",
                                                    options: {
                                                        offset: [0, -12],
                                                    },
                                                },
                                            ],
                                        }}
                                    >
                                        <div
                                            className={`${totalLayout === 1 ? "col-4" : "col-12"}`}
                                            style={{ marginTop: "5%" }}
                                        >
                                            <div
                                                className="cardSegment"
                                                style={{ cursor: "pointer", paddingBottom: 0 }}
                                                onClick={() => navigate(card.route)}
                                            >
                                                <div className="text-center">
                                                    <img
                                                        className="placeholderIcons"
                                                        src={card.icon}
                                                        alt={card.heading}
                                                    />
                                                </div>

                                                <div
                                                    className="sub-title text-center"
                                                    style={{ paddingBottom: 0 }}
                                                >
                                                    {card.heading}
                                                </div>

                                                <div className="introductionContent ">
                                                    <div>{card.intro}</div>
                                                </div>
                                            </div>
                                        </div>
                                    </Tooltip>
                                ))}
                            </div>
                        </div>
                    </div>
                )
            ) : (
                <div
                    className="chatHistory pt-4"
                    style={{
                        paddingBottom: inputHeight + "px",
                    }}
                >
                    <div className="messages">
                        {chats.map((chat, index) => {
                            const isEvaluated =
                                chat.evalData &&
                                chat.evalData.overall_score !== null &&
                                chat.evalData.overall_score !== undefined &&
                                !isNaN(Number(chat.evalData.overall_score));

                            return chat.sentByMe ? (
                                <div className="d-flex justify-content-end" key={index}>
                                    <div className="sender mb-3">
                                        {editIndex === index ? (
                                            <div>
                                                <TextField
                                                    variant="standard"
                                                    fullWidth
                                                    value={editedText}
                                                    multiline
                                                    autoFocus="true"
                                                    maxRows={4}
                                                    onChange={(e) => setEditedText(e.target.value)}
                                                    sx={{
                                                        minWidth: 500,
                                                        width: "100%",
                                                        fontFamily: FONT,
                                                        "& .MuiOutlinedInput-root": {
                                                            fontFamily: FONT,
                                                            "& fieldset": {
                                                                borderColor: T.accent,
                                                            },
                                                            "&:hover fieldset": {
                                                                borderColor: T.accent,
                                                            },
                                                            "&.Mui-focused fieldset": {
                                                                borderColor: T.accent,
                                                                borderWidth: "1.5px",
                                                            },
                                                        },
                                                    }}
                                                />
                                                <div className="d-flex justify-content-end mt-2">
                                                    <DoneIcon
                                                        className="cursor-pointer me-3"
                                                        sx={{ fontSize: "1.1rem" }}
                                                        onClick={() => handleEditSubmit(index)}
                                                    />
                                                    <CloseIcon
                                                        className="cursor-pointer"
                                                        sx={{ fontSize: "1.1rem" }}
                                                        onClick={() => {
                                                            setEditingIndex(null);
                                                        }}
                                                    />
                                                </div>
                                            </div>
                                        ) : (
                                            <div className="markdown">
                                                {chat.file &&
                                                    chat.file.length > 0 &&
                                                    chat.file.map((file) => (
                                                        <Box
                                                            className="me-5"
                                                            sx={{
                                                                display: "flex",
                                                                alignItems: "center",
                                                                gap: 1,
                                                                padding: "8px",
                                                                border: `1px solid ${T.border}`,
                                                                borderRadius: "8px",
                                                                backgroundColor: T.bg,
                                                                marginTop: "5px",
                                                                marginBottom: "5px",
                                                            }}
                                                        >
                                                            <InsertDriveFileIcon sx={{ color: T.accent }} />
                                                            <div style={{ fontSize: "0.9125rem", color: T.text }}>
                                                                {file.name}
                                                            </div>
                                                        </Box>
                                                    ))}

                                                <div className="d-flex justify-content-end">
                                                    <div className="pe-4 prompt-text">{chat.msg}</div>
                                                    <div className="d-flex align-items-end">
                                                        <ReactSVG
                                                            className="cursor-pointer pe-3"
                                                            src={edit}
                                                            onClick={() => {
                                                                setEditingIndex(index);
                                                                setEditedText(chat.msg);
                                                            }}
                                                        />
                                                        <ReactSVG
                                                            className="cursor-pointer"
                                                            src={dots}
                                                            onClick={(e) => {
                                                                handleMenu(e, index);
                                                            }}
                                                        />
                                                        <Menu
                                                            id="long-menu"
                                                            anchorEl={handleMenuAnchorEl}
                                                            open={Boolean(handleMenuAnchorEl)}
                                                            onClose={handleMenuClose}
                                                            PaperProps={{
                                                                style: {
                                                                    maxHeight: 162,
                                                                    width: "165px",
                                                                    padding: "0",
                                                                    borderRadius: "10px",
                                                                },
                                                            }}
                                                        >
                                                            <MenuItem onClick={savePrompt}>
                                                                <img
                                                                    src={saveChatPrompt}
                                                                    height={12}
                                                                    width={14}
                                                                    alt="icon"
                                                                    style={{ marginRight: "3%" }}
                                                                />
                                                                <div>Save to My Prompts</div>
                                                            </MenuItem>

                                                            <MenuItem onClick={handleMenuCopy}>
                                                                <img
                                                                    src={copyChat}
                                                                    height={12}
                                                                    width={14}
                                                                    alt="icon"
                                                                    style={{ marginRight: "3%" }}
                                                                />
                                                                <div>Copy</div>
                                                            </MenuItem>
                                                        </Menu>
                                                    </div>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            ) : (
                                <div
                                    className={`receiver mb-3 ${chat.generateResponse ? "receiver-thinking" : ""}`}
                                    key={index}
                                >
                                    {chat.generateResponse && (
                                        <div className="d-flex align-items-center">
                                            <PulseLoader
                                                size="sm"
                                                label={chat.thinkingStep || "Pulse is Thinking..."}
                                                showLabel
                                            />
                                        </div>
                                    )}
                                    {(chat.trace?.length > 0 || (!chat.generateResponse && chat.id)) && (
                                        <ReasoningTrace
                                            trace={chat.trace || []}
                                            open={chat.traceOpen}
                                            liveStatus={chat.liveStatus}
                                            isLive={chat.generateResponse}
                                            loading={chat.traceLoading}
                                            error={chat.traceLoadError}
                                            traceLoaded={chat.traceLoaded}
                                            onToggle={() => toggleTraceOpen(index)}
                                            onRetry={() => loadMessageTrace(chat.id)}
                                        />
                                    )}
                                    {!chat.generateResponse &&
                                        (chat.msg == "" ||
                                            chat.msg == undefined ||
                                            chat.msg == null) ? (
                                        <div>
                                            {chat.error ? (
                                                <div className="hardStopError">{chat.errorMsg}</div>
                                            ) : (
                                                <div className="hardStopError">
                                                    Not able to generate a response. Send a new prompt or
                                                    start a new chat.
                                                </div>
                                            )}
                                        </div>
                                    ) : (
                                        <>
                                            <>
                                                {chat.msg && (
                                                    <div
                                                        className="markdown"
                                                        style={{
                                                            width: "100%",
                                                            maxWidth: "100%",
                                                            overflowX: "auto",
                                                            overflowY: "hidden",
                                                        }}
                                                    >
                                                        {isJSON(chat.msg) ? (
                                                            <JsonTable data={JSON.parse(chat.msg)} />
                                                        ) : (
                                                            <ReactMarkdown
                                                                remarkPlugins={[remarkGfm]}
                                                                rehypePlugins={[rehypeSanitize]}
                                                            >
                                                                {chat.msg}
                                                            </ReactMarkdown>
                                                        )}
                                                    </div>
                                                )}
                                                {chat.file && (
                                                    <Box
                                                        onClick={() => handleChatFileClick(chat.file)}
                                                        sx={{
                                                            display: "flex",
                                                            alignItems: "center",
                                                            gap: 1.5,
                                                            padding: "10px 14px",
                                                            borderRadius: "10px",
                                                            background: T.accentBg,
                                                            border: `1px solid ${T.border}`,
                                                            width: "fit-content",
                                                            mt: 2,
                                                            cursor: "pointer",
                                                            transition: "all 0.2s ease",
                                                            boxShadow: "0 1px 2px rgba(0,0,0,0.05)",

                                                            "&:hover": {
                                                                boxShadow: "0 4px 12px rgba(0,0,0,0.08)",
                                                                transform: "translateY(-1px)",
                                                                borderColor: T.accent,
                                                            },
                                                        }}
                                                    >
                                                        <Box
                                                            sx={{
                                                                display: "flex",
                                                                alignItems: "center",
                                                                justifyContent: "center",
                                                                width: 26,
                                                                height: 30,
                                                                borderRadius: "8px",
                                                                backgroundColor: T.accent,
                                                                color: "#fff",
                                                            }}
                                                        >
                                                            <InsertDriveFileIcon fontSize="small" />
                                                        </Box>
                                                        <Box
                                                            sx={{ display: "flex", flexDirection: "column" }}
                                                        >
                                                            <div
                                                                style={{
                                                                    fontSize: "0.9125rem",
                                                                    fontWeight: 600,
                                                                    maxWidth: "220px",
                                                                    overflow: "hidden",
                                                                    textOverflow: "ellipsis",
                                                                    whiteSpace: "nowrap",
                                                                    color: T.text,
                                                                }}
                                                            >
                                                                {chat.file.name}
                                                            </div>

                                                            <div
                                                                style={{
                                                                    fontSize: "0.7875rem",
                                                                    color: T.muted,
                                                                }}
                                                            >
                                                                Click to preview
                                                            </div>
                                                        </Box>
                                                    </Box>
                                                )}
                                            </>
                                            {chat.showLable && (
                                                <div className="d-flex justify-content-end">
                                                    <ReactSVG
                                                        className={`cursor-pointer pe-3 action ${chat.reaction_score === 1 ? "active" : ""}`}
                                                        src={thumbsupdown}
                                                        onClick={() => {
                                                            chat.reaction_score !== 1
                                                                ? handleReactions(chat.id, 1, index, "", "")
                                                                : "";
                                                        }}
                                                    />
                                                    <ReactSVG
                                                        className={`cursor-pointer ps-3 action dislike ${chat.reaction_score === -1 ? "active" : ""}`}
                                                        src={thumbsupdown}
                                                        onClick={() => {
                                                            chat.reaction_score !== -1
                                                                ? handleThumbsdown(chat.id, -1, index)
                                                                : "";
                                                        }}
                                                    />
                                                    {copied ? (
                                                        <DoneIcon className="copy" sx={{ fontSize: "1.1rem" }} />
                                                    ) : (
                                                        <ReactSVG
                                                            className="cursor-pointer copy"
                                                            src={copy}
                                                            style={{ marginTop: "-1px" }}
                                                            onClick={() => {
                                                                handleCopy(chat.msg);
                                                            }}
                                                        />
                                                    )}

                                                    <Tooltip
                                                        arrow
                                                        placement="right"
                                                        componentsProps={{
                                                            tooltip: {
                                                                sx: {
                                                                    backgroundColor: "transparent",
                                                                    p: 0,
                                                                },
                                                            },
                                                        }}
                                                        title="Evaluation Report"
                                                    >
                                                        <ConfidenceTrigger
                                                            eval_id={chat?.id}
                                                            url="/conversations/v3/eval"
                                                            setReportData={setReportData}
                                                            setReportOpen={setReportOpen}
                                                        />
                                                    </Tooltip>

                                                    <InfoOutlinedIcon
                                                        className="cursor-pointer ms-2"
                                                        onClick={() => {
                                                            const insightData =
                                                                chat?.retrieval_data || chat?.retrieval;

                                                                setInsightModal({
                                                                    open: true,
                                                                    data: insightData,
                                                                });
                                                        }}
                                                    />
                                                </div>
                                            )}
                                        </>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                    <div
                        ref={bottomRef}
                        style={{ scrollMarginBottom: inputHeight + 20 }}
                    />
                </div>
            )}

            {/* Ask Anything */}
            {(!isNewChatFlow || chats.length > 0) && renderComposer(false)}

            <SavePromptModal
                open={open}
                onClose={setIsCreateModalOpen}
                visibility={visibility}
                title={title}
                testingType={testingType}
                testingPhase={testingPhase}
                persona={persona}
                desc={desc}
                tags={tags}
                heading={heading}
                status={status}
                promptId={promptId}
            />

            <FeedbackV2
                open={openFeedbackModal.open}
                handleClose={handleFeedbackClose}
            />

            <AllFilesUploadModal
                open={openFileUpload}
                onConfirm={handleFileChange}
                onClose={() => setOpenFileUpload(false)}
            />

            <AnswerInsightsModal
                open={insightModal.open}
                data={insightModal.data}
                onClose={() => setInsightModal({ open: false, data: null })}
            />

            <Dialog
                open={reportOpen}
                onClose={() => setReportOpen(false)}
                maxWidth="md"
                fullWidth
                PaperProps={{
                    sx: {
                        borderRadius: "16px",
                        boxShadow: "0 20px 60px rgba(0,0,0,0.25)",
                    },
                }}
            >
                <EvaluationReport
                    data={reportData}
                    onClose={() => setReportOpen(false)}
                />
            </Dialog>

            <Dialog
                open={filePreview.open}
                maxWidth="lg"
                fullWidth
                PaperProps={{
                    sx: {
                        borderRadius: "16px",
                        overflow: "hidden",
                        minHeight: "70vh",
                        boxShadow: "0 20px 60px rgba(0,0,0,0.25)",
                        fontFamily: FONT,
                    },
                }}
                onClose={() =>
                    setFilePreview({
                        open: false,
                        file: null,
                        url: null,
                        type: null,
                        content: null,
                    })
                }
            >
                <DialogTitle
                    sx={{
                        borderBottom: `1px solid ${T.border}`,
                        fontWeight: 700,
                        fontSize: "1.1rem",
                        fontFamily: FONT,
                        color: T.text,
                        px: 3,
                        py: 2,
                    }}
                >
                    {filePreview.file?.name}
                </DialogTitle>

                <DialogContent
                    dividers
                    sx={{
                        p: 3,
                        backgroundColor: T.bg,
                        height: "70vh",
                        overflow: "auto",
                        fontFamily: FONT,
                    }}
                >
                    {filePreview.type === "pdf" && filePreview.url && (
                        <iframe
                            src={filePreview.url}
                            width="100%"
                            height="700px"
                            title="preview"
                            style={{
                                border: `1px solid ${T.border}`,
                                borderRadius: "10px",
                                background: T.surface,
                            }}
                        />
                    )}

                    {filePreview.type === "txt" && (
                        <Box
                            sx={{
                                background: T.surface,
                                border: `1px solid ${T.border}`,
                                borderRadius: "10px",
                                p: 3,
                                fontFamily: "Consolas, Monaco, monospace",
                                fontSize: "0.975rem",
                                color: T.text,
                                lineHeight: 1.8,
                                whiteSpace: "pre-wrap",
                                overflowY: "auto",
                                maxHeight: "70vh",
                                boxShadow: "0 1px 2px rgba(0,0,0,0.05)",
                            }}
                        >
                            {filePreview.content}
                        </Box>
                    )}

                    {filePreview.type === "docx" && (
                        <Box
                            sx={{
                                background: T.surface,
                                border: `1px solid ${T.border}`,
                                borderRadius: "10px",
                                p: 4,
                                maxHeight: "70vh",
                                overflowY: "auto",
                                boxShadow: "0 1px 2px rgba(0,0,0,0.05)",
                                fontFamily: FONT,

                                "& h1": {
                                    fontSize: "1.85rem",
                                    fontWeight: 700,
                                    color: T.text,
                                    mb: 2,
                                },

                                "& h2": {
                                    fontSize: "1.35rem",
                                    fontWeight: 700,
                                    color: T.text,
                                    mb: 2,
                                },

                                "& p": {
                                    fontSize: "0.9125rem",
                                    lineHeight: 1.7,
                                    color: T.muted,
                                    mb: 2,
                                },

                                "& ul": {
                                    pl: 3,
                                },

                                "& li": {
                                    mb: 1,
                                },

                                "& table": {
                                    width: "100%",
                                    borderCollapse: "collapse",
                                    mt: 2,
                                    mb: 2,
                                },

                                "& th": {
                                    background: T.bg,
                                    color: T.muted,
                                    fontWeight: 700,
                                    fontSize: "0.7875rem",
                                    letterSpacing: ".5px",
                                    border: `1px solid ${T.border}`,
                                    padding: "9px 10px",
                                    textAlign: "left",
                                },

                                "& td": {
                                    border: `1px solid ${T.border}`,
                                    fontSize: "0.85rem",
                                    color: T.text,
                                    padding: "9px 10px",
                                },
                            }}
                            dangerouslySetInnerHTML={{
                                __html: filePreview.content,
                            }}
                        />
                    )}

                    {filePreview.type === "xlsx" && (
                        <Box
                            sx={{
                                background: T.surface,
                                borderRadius: "10px",
                                overflow: "hidden",
                                border: `1px solid ${T.border}`,
                                boxShadow: "0 1px 2px rgba(0,0,0,0.05)",
                            }}
                        >
                            <TableContainer
                                sx={{
                                    maxHeight: "70vh",
                                }}
                            >
                                <Table stickyHeader>
                                    <TableHead>
                                        <TableRow>
                                            {filePreview.content?.[0]?.map((header, index) => (
                                                <TableCell
                                                    key={index}
                                                    sx={{
                                                        backgroundColor: T.bg,
                                                        color: T.muted,
                                                        fontWeight: 700,
                                                        fontSize: "0.7875rem",
                                                        letterSpacing: ".5px",
                                                        fontFamily: FONT,
                                                        borderBottom: `1px solid ${T.border}`,
                                                    }}
                                                >
                                                    {String(header).toUpperCase()}
                                                </TableCell>
                                            ))}
                                        </TableRow>
                                    </TableHead>

                                    <TableBody>
                                        {filePreview.content?.slice(1)?.map((row, rowIndex) => (
                                            <TableRow key={rowIndex} hover>
                                                {row.map((cell, cellIndex) => (
                                                    <TableCell
                                                        key={cellIndex}
                                                        sx={{
                                                            fontSize: "0.85rem",
                                                            color: T.text,
                                                            fontFamily: FONT,
                                                            borderBottom: `1px solid ${T.border}`,
                                                        }}
                                                    >
                                                        {cell}
                                                    </TableCell>
                                                ))}
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </TableContainer>
                        </Box>
                    )}
                </DialogContent>

                <DialogActions
                    sx={{
                        borderTop: `1px solid ${T.border}`,
                        px: 3,
                        py: 2,
                    }}
                >
                    <Button
                        variant="outlined"
                        onClick={() =>
                            setFilePreview({
                                open: false,
                                file: null,
                                url: null,
                                type: null,
                                content: null,
                            })
                        }
                        sx={{
                            fontFamily: FONT,
                            fontWeight: 600,
                            textTransform: "none",
                            borderRadius: "8px",
                            borderColor: T.border2,
                            color: T.muted,
                            "&:hover": { borderColor: T.accent, background: T.accentBg },
                        }}
                    >
                        Close
                    </Button>

                    <Button
                        variant="contained"
                        sx={{
                            fontFamily: FONT,
                            fontWeight: 700,
                            textTransform: "none",
                            borderRadius: "8px",
                            boxShadow: "none",
                            backgroundColor: T.accent,
                            "&:hover": { backgroundColor: T.accent, boxShadow: "none" },
                        }}
                        onClick={() => {
                            if (!filePreview.blob) return;

                            const downloadUrl = window.URL.createObjectURL(filePreview.blob);

                            const a = document.createElement("a");
                            a.href = downloadUrl;
                            a.download = filePreview.file.name;

                            document.body.appendChild(a);
                            a.click();
                            document.body.removeChild(a);

                            window.URL.revokeObjectURL(downloadUrl);
                        }}
                    >
                        Download
                    </Button>
                </DialogActions>
            </Dialog>

            <FilePreviewModal
                open={remoteFilePreview.open}
                remoteFile={remoteFilePreview.file}
                baseUrl={import.meta.env.VITE_DEEP_AGENT_API_BASE_URL}
                onClose={() => setRemoteFilePreview({ open: false, file: null })}
            />
        </div>
    );
}
