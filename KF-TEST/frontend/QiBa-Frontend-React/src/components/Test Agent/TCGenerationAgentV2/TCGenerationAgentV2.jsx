import React, { useState, useRef, useEffect } from 'react'
import { useSelector, useDispatch } from "react-redux";
import ConfirmationModal from '../../../common/ConfirmationModal';
import GenerateBDD from './generateBDD';
import { setSelectedTestAgentDetails } from "../testAgentSlice";
import { TextField, Box, Button, colors, IconButton, Collapse, Typography } from '@mui/material';
import { test_case_gen_v2, test_case_scenario_creation } from '../TestAgentService';
import getUserDataFromLocalStorage from '../../LocalStorage/localStorageService';
import InsertDriveFileIcon from '@mui/icons-material/InsertDriveFile';
import CloseIcon from '@mui/icons-material/Close';
import Tooltip from '@mui/material/Tooltip';
import CircularProgress from '@mui/material/CircularProgress';

import OpenInFullIcon from '@mui/icons-material/OpenInFull';
import CloseFullscreenIcon from '@mui/icons-material/CloseFullscreen';

import { ReactSVG } from 'react-svg';
import add from '../../../assets/add.svg';
import pencil from '../../../assets/pencil.svg';
import send from '../../../assets/arrow-up-gradient.svg';
import tools from '../../../assets/tools.svg';
import back from '../../../assets/back.svg';
import StopCircleIcon from '@mui/icons-material/StopCircle';
import idPng from '../../../assets/link.svg';
import xls from '../../../assets/xls.svg';
import txt from '../../../assets/txt.svg';
import image from '../../../assets/image.svg';
import backCurve from '../../../assets/back-curve.svg';
import AnimatedDots from "../AnimatedDots";
import { showAlert } from '../../../common/AlertMessage';
import ScorerAgentResponse from '../Agent Response/ScorerAgentResponse';
import UpliftAgentResponse from '../Agent Response/UpliftAgentResponse';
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
import StatusDiagram from './StatusDiagram';
import RouteToIQE from './RouteToIQE';
import FormGroup from '@mui/material/FormGroup';
import FormControlLabel from '@mui/material/FormControlLabel';
import Switch from '@mui/material/Switch';
import feature from '../../../assets/feature.svg';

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

const loadingStepsListDetails = [

    "Connecting to JIRA",
    "User Story Extraction",
    "Evaluating user story quality and recommending ISO/ISTQB® (Global) | ASTQB® (US) aligned standards"
];
export default function TCGenerationAgentV2({ backToHome }) {
    const BASE_URL = import.meta.env.VITE_STREAM_V2_API_BASE_URL;
    const BASE_URL1 = import.meta.env.VITE_AGENT_STREAM_API_URL;
    const [msgLoading, setMsgLoading] = useState(false);
    const { selectedTestAgentDetails } = useSelector((state) => state.testAgent);
    const [inputVal, setInputVal] = useState('');
    const [userInput, setUserInput] = useState('');
    const [chats, setChats] = useState([]);
    const [loadingIntermediate, setLoadingIntermediate] = useState(false);
    const [loadingMsg, setLoadingMsg] = useState('');
    const bottomRef = useRef(null)
    const dispatch = useDispatch();
    const abortControllerRef = useRef(new AbortController());
    const fileInputRef = useRef(null);
    const fileInputRef1 = useRef(null);
    const fileInputRef2 = useRef(null);
    const fileInputRef3 = useRef(null);
    const fileInputRef4 = useRef(null);
    const [uploadedFile, setUploadedFile] = useState([]);
    const [downloadStatus, setDownloadStatus] = useState(false);
    const [Selectedvalue, setValue] = useState('');
    const [BDDFile, setBDDFile] = useState([]);
    const [uploadedTestScenario, setTestScenerio] = useState(null);
    const barRef = useRef(null);
    const [barHeight, setBarHeight] = useState(0);
    const [placeholderText, setPlaceholder] = useState('Enter the Story ID (e.g., SPECT-400)')
    const [generateBDD, setGenerateBDD] = useState(false);
    const [endpointError, setEndpointError] = useState(false);
    const [BDDError, setBDDError] = useState(false);
    const [hardStop, setHardStop] = useState(false);
    const [agentResponse, setAgentResponse] = useState({})
    const [latestStep, setLatestStep] = useState("")
    const lastBDDCallRef = useRef(null);
    const [flowStatus, setFlowStatus] = useState([
        { heading: 'Story Evaluation', status: 'Pending' },
        { heading: 'Story Upliftment', status: 'Pending' },
        { heading: 'Test Ideas Generation', status: 'Pending' },
        { heading: 'BDD Scenarios & Test Case Generation', status: 'Pending' },
    ])

    const [collapsed, setCollapsed] = useState(false);
    const [openConfirmationModal, setConfirmationModal] = useState(false);
    const [openBDD, setOpenBDD] = useState(false);
    const [loadingMsgList, setLoadingMsgList] = useState([])
    const intervalRef = useRef(null);
    const stepIndexRef = useRef(0);
    const [userName, setUserName] = useState("")
    const [undoSnapshot, setUndoSnapshot] = useState(null);
    const [impactedPathFlag, setImpactedPathFlag] = useState(true)
    const [BDDWithoutImage, setBDDWithoutImage] = useState(false);


    const scrollContainerRef = useRef(null);
    const bottomSentinelRef = useRef(null);


    useEffect(() => {
        if (!bottomSentinelRef.current) return;

        bottomSentinelRef.current.scrollIntoView({
            behavior: "smooth",
            block: "start",
        });

        const id = requestAnimationFrame(() => {
            const c = scrollContainerRef.current;
            if (c) c.scrollBy({ top: 80, left: 0, behavior: "smooth" });
        });

        return () => cancelAnimationFrame(id);
    }, [msgLoading]);


    useEffect(() => {
        setUserName((getUserDataFromLocalStorage().userFname ?? "") + ' ' + (getUserDataFromLocalStorage().userLname ?? ""));
        setPlaceholder('')
        const el = barRef.current;
        if (!el) return;

        setBarHeight(el.offsetHeight);

        const ro = new ResizeObserver((entries) => {
            for (const entry of entries) {
                const newHeight =
                    entry.contentRect?.height ?? el.offsetHeight;
                setBarHeight(Math.round(newHeight));
            }
        });
        ro.observe(el);

        const onResize = () => setBarHeight(el.offsetHeight);
        window.addEventListener('resize', onResize);

        return () => {
            stopLoadingSequence();
            ro.disconnect();
            window.removeEventListener('resize', onResize);
        };
    }, []);

    const handleChange = (newValue) => {
        console.log(newValue)
        if (newValue !== null) {
            setValue(newValue);
            if (newValue == 'storyId') {
                setPlaceholder('Enter the Story ID (e.g., SPECT-400)')
            } else if (newValue == 'storyText') {
                setPlaceholder('Paste or type the user story here...')
            } else if (newValue == 'jiraLink') {
                setPlaceholder('Paste the JIRA issue URL here...')
            }
        }
    };

    useEffect(() => {
        console.log('console', chats)
        if (bottomRef.current) {
            bottomRef.current.scrollIntoView({ behavior: 'smooth' });
        }
    }, [chats]);

    const handlePaste = async () => {
        try {
            const text = await navigator.clipboard.readText();
            setInputVal(text)
        } catch (err) {
            console.error('Failed to read clipboard contents: ', err);
        }
    };

    const handleKeyDown = (e) => {
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            submitValue();
        }
    };

    const submitValue = () => {
        if (Selectedvalue == 'storyId') {
            console.log(uploadedFile)
            if (!inputVal.trim()) return;
            setCollapsed(true);

            setLoadingIntermediate(true);
            setUserInput(inputVal);
            // setLoadingMsg('Evaluating user story quality and recommending ISO/ISTQB® (Global) | ASTQB® (US) aligned standards');
            const userMessage = {
                id: Date.now().toString(),
                sentByMe: true,
                msg: inputVal.trim(),
                file: uploadedFile && uploadedFile.length > 0
                    ? uploadedFile.map(file => ({
                        name: file.name,
                        url: URL.createObjectURL(file),
                        type: file.type
                    }))
                    : []
            };
            setChats(prev => [...prev, userMessage]);
            setMsgLoading(true);
            // getResponse(inputVal.trim());
            callScorerAgent(inputVal.trim())
            setInputVal("");
            if (fileInputRef.current) {
                fileInputRef.current.value = null;
            }
            setUploadedFile([])
        } else {





            setCollapsed(true);

            setLoadingIntermediate(true);
            setUserInput(inputVal);

            const userMessage = {
                id: Date.now().toString(),
                sentByMe: true,
                msg: inputVal.trim(),
                file: uploadedFile && uploadedFile.length > 0
                    ? uploadedFile.map(file => ({
                        name: file.name,
                        url: URL.createObjectURL(file),
                        type: file.type
                    }))
                    : []
            };
            setChats(prev => [...prev, userMessage]);
            setMsgLoading(true);
            proceedWithStoryText(inputVal.trim())
            setInputVal("");
            if (fileInputRef.current) {
                fileInputRef.current.value = null;
            }
            setUploadedFile([])




        }

    };

    const startLoadingSequence = () => {

        setLoadingMsgList(['Getting ready']);
        stepIndexRef.current = 0;

        intervalRef.current = setInterval(() => {
            if (stepIndexRef.current < loadingStepsListDetails.length) {
                setLoadingMsgList(prev => [
                    ...prev,
                    loadingStepsListDetails[stepIndexRef.current]
                ]);

                stepIndexRef.current += 1;
            } else {
                stopLoadingSequence();
            }
        }, 3000);
    };


    const stopLoadingSequence = () => {
        if (intervalRef.current) {
            clearInterval(intervalRef.current);
            intervalRef.current = null;
        }
    };


    const proceedWithStoryText = (value) => {
        console.log(value)
        setLoadingMsg('Generating test ideas based on the defined acceptance criteria and mapping associated functions to assess potential risks and impacts')
        setMsgLoading(true);
        setLoadingIntermediate(true);
        const urlScenario = `${BASE_URL1}/testcases/scenario/generate`;
        const formData1 = new FormData();
        formData1.append('uplifted_story_text', value);
        if (uploadedFile.length != 0) {
            uploadedFile.map(file => (
                formData1.append('images', file)
            ))
        }
        handleTestCaseCreation(urlScenario, formData1)


    }



    const getResponse = (value) => {
        abortControllerRef.current = new AbortController();
        const signal = abortControllerRef.current.signal;

        const urlStory = `${BASE_URL}/testcases/input-director`;

        const formData = new FormData();
        formData.append('story_text', Selectedvalue == 'storyId' ? value.startsWith('@') ? value : '@' + value : value);
        if (uploadedFile.length != 0) {
            uploadedFile.map(file => (
                formData.append('images', file)
            ))
        }
        test_case_gen_v2(urlStory, formData, signal)
            .then((data) => {
                console.log(data)
                if (data.success) {
                    let url = data.download_url;
                    let response = data.data;
                    setChats(prev => [...prev, {
                        id: `resp-${Date.now()}`,
                        sentByMe: false,
                        msg: data,
                        step: 'step1'
                    }]);
                    setMsgLoading(false);
                    setLoadingIntermediate(false);
                    setLoadingMsg('');
                } else {
                    setMsgLoading(false);
                    setLoadingIntermediate(false);
                    setLoadingMsg('');
                }

            }
            )
            .catch((err) => {
                setMsgLoading(false);
                setLoadingIntermediate(false);
                setLoadingMsg('');
                console.error('Error fetching users:', err);
            });
    }

    const callScorerAgent = (
        issueId,

    ) => {
        startLoadingSequence()
        setEndpointError(false)
        setHardStop(false);
        // setFlowStatus((prev) =>
        //     prev.map((item) =>
        //         item.heading === 'Story Evaluation'
        //             ? { ...item, status: 'Processing' }
        //             : item
        //     )
        // );
        setFlowStatus([
            { heading: 'Story Evaluation', status: 'Processing' },
            { heading: 'Story Upliftment', status: 'Pending' },
            { heading: 'Test Ideas Generation', status: 'Pending' },
            { heading: 'BDD Scenarios & Test Case Generation', status: 'Pending' },
        ])
        abortControllerRef.current = new AbortController();
        const signal = abortControllerRef.current.signal;
        const url = `${BASE_URL1}/testcases/scorer`;
        const headers = {
            Authorization: 'Bearer ' + getUserDataFromLocalStorage().authToken,
        };
        const payload = new URLSearchParams({
            issue_id: issueId,
            impacted_path_flag: impactedPathFlag
        });

        return fetch(url, {
            method: "POST",
            headers: {
                ...headers,
                Accept: "application/json",
                "Content-Type": "application/x-www-form-urlencoded",
            },
            body: payload.toString(),
            signal
        })
            .then((res) => {
                if (!res.ok) {
                    stopLoadingSequence();
                    setLoadingMsgList([])

                    setFlowStatus((prev) =>
                        prev.map((item) =>
                            item.heading === 'Story Evaluation'
                                ? { ...item, status: 'Failed' }
                                : item
                        )
                    );

                    throw new Error(`API failed with status ${res.status}`);
                }
                return res.json();
            })
            .then((data) => {
                console.log(data);
                stopLoadingSequence();
                setLoadingMsgList([])

                setFlowStatus((prev) =>
                    prev.map((item) =>
                        item.heading === 'Story Evaluation'
                            ? { ...item, status: 'Completed' }
                            : item
                    )
                );

                if (data.success) {
                    setLatestStep("step1")
                    setAgentResponse({ ...agentResponse, agent1: data })

                    setChats((prev) => [
                        ...prev,
                        {
                            id: `resp-${Date.now()}`,
                            sentByMe: false,
                            msg: data,
                            step: "step1",
                        },
                    ]);
                    setMsgLoading(false);
                    setLoadingIntermediate(false);
                    setLoadingMsg('');
                } else {
                    setMsgLoading(false);
                    setLoadingIntermediate(false);
                    setLoadingMsg('');
                    setEndpointError(true)
                    setFlowStatus((prev) =>
                        prev.map((item) =>
                            item.heading === 'Story Evaluation'
                                ? { ...item, status: 'Failed' }
                                : item
                        )
                    );
                }

            })
            .catch((err) => {
                stopLoadingSequence();
                setLoadingMsgList([])
                setEndpointError(true);
                setMsgLoading(false);
                setLoadingIntermediate(false);
                setLoadingMsg('');
                setFlowStatus((prev) =>
                    prev.map((item) =>
                        item.heading === 'Story Evaluation'
                            ? { ...item, status: 'Failed' }
                            : item
                    )
                );
                console.error("Error fetching users:", err);

            });
    };

    const callUpliftAgent = (
        issueId

    ) => {

        setHardStop(false);
        setEndpointError(false)
        setMsgLoading(true);
        setLoadingIntermediate(true);
        setLoadingMsg('Refining user story and acceptance criteria for clarity, completeness and testability');
        setFlowStatus((prev) =>
            prev.map((item) =>

                item.heading === 'Story Upliftment'
                    ? { ...item, status: 'Processing' }
                    : item.heading === "Story Evaluation"
                        ? { ...item, status: 'Completed' }
                        : item.heading === "Test Ideas Generation"
                            ? { ...item, status: 'Pending' }
                            : item
            )
        );

        abortControllerRef.current = new AbortController();
        const signal = abortControllerRef.current.signal;
        const url = `${BASE_URL1}/testcases/uplift`;
        const scorerTableName = agentResponse?.agent1?.tracking?.scorer_table_name
        const scorerSrNo = agentResponse?.agent1?.tracking?.scorer_sr_no
        const qeResultJsonPath = agentResponse?.agent1?.data?.combined_path
        const impacted_path_triplets = agentResponse?.agent1?.data?.scorer_response?.data?.impacted_path_triplets || []

        const formData = new URLSearchParams();
        formData.append("scorer_table_name", scorerTableName);
        formData.append("scorer_sr_no", scorerSrNo);
        formData.append("qe_result_json_path", qeResultJsonPath);
        formData.append("issue_id", issueId);
        formData.append(
            "impacted_path_triplets",
            JSON.stringify(impacted_path_triplets)
        );
        setLatestStep("")
        // setChats((prev) => [
        //     ...prev,
        //     {
        //         id: `resp-${Date.now()}`,
        //         sentByMe: true,
        //         msg: issueId,
        //         step: "step2",
        //     },
        // ]);

        const headers = {
            Authorization: 'Bearer ' + getUserDataFromLocalStorage().authToken,
        };
        fetch(url, {
            method: "POST",
            headers: {
                ...headers,
                Accept: "application/json",
                "Content-Type": "application/x-www-form-urlencoded",
            },
            body: formData.toString(),
            signal
        })
            .then((res) => {
                if (!res.ok) {
                    setFlowStatus((prev) =>
                        prev.map((item) =>

                            item.heading === 'Story Upliftment'
                                ? { ...item, status: 'Failed' }
                                : item
                        )
                    );
                    throw new Error(`API failed with status ${res.status}`);

                }
                setLatestStep("step1")
                return res.json();
            })
            .then((data) => {
                console.log(data);

                if (data?.success) {
                    setFlowStatus((prev) =>
                        prev.map((item) =>

                            item.heading === 'Story Upliftment'
                                ? { ...item, status: 'Expert Co-Authoring' }
                                : item
                        )
                    );
                    setLatestStep("step2")
                    setAgentResponse({
                        ...agentResponse,
                        agent2: data,
                    });

                    setChats((prev) => [
                        ...prev,
                        {
                            id: `resp-${Date.now()}`,
                            sentByMe: false,
                            msg: data,
                            fileName:
                                data?.data?.tags?.system_module_extraction_llm_response ? (JSON.parse(data?.data?.tags?.system_module_extraction_llm_response)?.module)
                                    ? JSON.parse(data?.data?.tags?.system_module_extraction_llm_response).module.replace(/\s+/g, "") + '_' : "" : '',
                            step: "step2",
                        },
                    ]);
                    setMsgLoading(false);
                    setLoadingIntermediate(false);
                    setLoadingMsg('');
                } else {
                    setEndpointError(false)
                    setMsgLoading(false);
                    setLoadingIntermediate(false);
                    setLoadingMsg('');
                    setFlowStatus((prev) =>
                        prev.map((item) =>

                            item.heading === 'Story Upliftment'
                                ? { ...item, status: 'Failed' }
                                : item
                        )
                    );
                }

            })
            .catch((err) => {
                console.error("Error calling uplift agent:", err);
                setMsgLoading(false);
                setLoadingIntermediate(false);
                setLoadingMsg('');
                setLatestStep("step1")
                setEndpointError(true);
                setFlowStatus((prev) =>
                    prev.map((item) =>

                        item.heading === 'Story Upliftment'
                            ? { ...item, status: 'Failed' }
                            : item
                    )
                );
            });
    };


    const supportsFilePicker = () =>
        typeof window !== 'undefined' && 'showSaveFilePicker' in window;

    const handleupliftDownload = async (downloadUrl, suggestedName) => {
        setDownloadStatus(true);

        try {
            const res = await fetch(downloadUrl);
            if (!res.ok) {
                showAlert(`Download failed (HTTP ${res.status})`, 'error');
                setDownloadStatus(false);
                return false;
            }

            const blob = await res.blob();
            const type = blob.type || res.headers.get('content-type') || '';
            if (/text\/html/i.test(type)) {
                showAlert('Download failed (received HTML error page).', 'error');
                setDownloadStatus(false);
                return false;
            }

            if (supportsFilePicker()) {
                let extension = suggestedName.includes(".")
                    ? suggestedName.split(".").pop()
                    : "txt";
                const handle = await window.showSaveFilePicker({
                    suggestedName: suggestedName,
                    types: [
                        {
                            description: "File",
                            accept: { "text/plain": [`.${extension}`] }
                        }
                    ]
                }).catch((err) => {
                    if (err?.name === 'AbortError') {
                        showAlert('Download cancelled', 'error');
                        setDownloadStatus(false);
                        return null;
                    }
                    throw err;
                });

                if (!handle) return false;

                const writable = await handle.createWritable();
                await writable.write(blob);
                await writable.close();

                setChats(prev => {
                    if (prev.length === 0) return prev;
                    const lastIdx = prev.length - 1;
                    const updatedLast = { ...prev[lastIdx], step: 'step5' };
                    return [...prev.slice(0, lastIdx), updatedLast];
                });
                showAlert('File saved successfully', 'success');
                setDownloadStatus(false);
                return true;
            }

            const blobUrl = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = blobUrl;
            a.download = suggestedName;
            a.rel = 'noopener';
            document.body.appendChild(a);
            a.click();
            a.remove();
            URL.revokeObjectURL(blobUrl);

            setChats(prev => {
                if (prev.length === 0) return prev;
                const lastIdx = prev.length - 1;
                const updatedLast = { ...prev[lastIdx], step: 'step5' };
                return [...prev.slice(0, lastIdx), updatedLast];
            });
            showAlert('Download started. If you cancelled the browser dialog, try again.', 'info');
            setDownloadStatus(false);
            return true;
        } catch (err) {
            console.error(err);
            showAlert('Download failed. Please try again.', 'error');
            setDownloadStatus(false);
            return false;
        }
    };





    const uploadUplift = (e) => {


        const files = e;
        console.log(files)
        const userMessage = {
            id: Date.now().toString(),
            sentByMe: true,
            msg: "",
            file: files &&
            {
                name: files.name,
                url: URL.createObjectURL(files),
                type: files.type
            },
            step: ""
        };
        console.log(userMessage)
        setChats(prev => {
            if (prev.length === 0) return prev;
            const lastIdx = prev.length - 1;
            const updatedLast = { ...prev[lastIdx], step: 'step8' };
            return [...prev.slice(0, lastIdx), updatedLast];
        });
        setChats(prev => [...prev, userMessage]);


        setMsgLoading(true);
        setLoadingIntermediate(true);
        setLoadingMsg('Generating test ideas based on the defined acceptance criteria and mapping associated functions to assess potential risks and impacts')
        const urlScenario = `${BASE_URL1}/testcases/scenario/generate`;
        const formData1 = new FormData();

        // formData1.append(
        //     'uplifted_story_text',
        //     JSON.stringify(agentResponse?.agent2?.data?.final_uplifted_story || {})
        // );

        formData1.append(
            'uplifted_story_text',
            ''
        );

        formData1.append('uplifted_story_file', e);




        formData1.append('scorer_table_name', agentResponse?.agent2?.tracking?.scorer_table_name);
        formData1.append('scorer_sr_no', agentResponse?.agent2?.tracking?.scorer_sr_no);

        if (uploadedFile.length != 0) {
            uploadedFile.map(file => (
                formData1.append('images', file)
            ))
        }
        handleTestCaseCreation(urlScenario, formData1)

    }

    const handleTestCaseCreation = (url, payload) => {
        abortControllerRef.current = new AbortController();
        const signal = abortControllerRef.current.signal;
        setLatestStep("")
        setFlowStatus((prev) =>
            prev.map((item) =>
                item.heading === 'Test Ideas Generation'
                    ? { ...item, status: 'Processing' }
                    : item.heading === 'Story Upliftment' ?
                        { ...item, status: 'Completed' } :
                        item.heading === 'Story Evaluation' ?
                            { ...item, status: 'Completed' }

                            : item
            )
        );
        setEndpointError(false);
        setHardStop(false);
        test_case_scenario_creation(url, payload, signal).then((data1) => {
            console.log(data1)
            if (data1.success) {
                setFlowStatus((prev) =>
                    prev.map((item) =>
                        item.heading === 'Test Ideas Generation'
                            ? { ...item, status: 'Expert Co-Authoring' }

                            : item
                    )
                );
                setLatestStep("")
                setAgentResponse({ ...agentResponse, agent3: data1 })
                setChats(prev => {
                    if (prev.length === 0) return prev;
                    const lastIdx = prev.length - 1;
                    const updatedLast = { ...prev[lastIdx], step: 'step2' };
                    let obj = {
                        id: `resp-${Date.now()}`,
                        sentByMe: false,
                        msg: data1,
                        fileName:
                            (data1?.excel_json_data || []).find(o => o?.Module != null)
                                ? data1?.excel_json_data.find(o => o?.Module != null).Module.replace(/ /g, "") + '_' : "",
                        step: 'step3'
                    }
                    setMsgLoading(false);
                    setLoadingIntermediate(false);
                    setLoadingMsg('');
                    return [...prev.slice(0, lastIdx), updatedLast, obj];
                });
            } else {
                setMsgLoading(false);
                setLoadingIntermediate(false);
                setLoadingMsg('');
                setEndpointError(true);
                setFlowStatus((prev) =>
                    prev.map((item) =>
                        item.heading === 'Test Ideas Generation'
                            ? { ...item, status: 'Failed' }

                            : item
                    )
                );
            }

        }, err => {
            setLatestStep("step2")
            setMsgLoading(false);
            setLoadingIntermediate(false);
            setLoadingMsg('');
            setEndpointError(true);
            setFlowStatus((prev) =>
                prev.map((item) =>
                    item.heading === 'Test Ideas Generation'
                        ? { ...item, status: 'Failed' }

                        : item
                )
            );
        })
    }

    const handleTestCaseCreationWithSkip = (data) => {
        setLatestStep("")
        setMsgLoading(true);
        setLoadingIntermediate(true);
        setLoadingMsg('Generating test ideas based on the defined acceptance criteria and mapping associated functions to assess potential risks and impacts')
        console.log(data)
        const urlScenario = `${BASE_URL1}/testcases/scenario/generate`;
        const scorerTableName = agentResponse?.agent1?.tracking?.scorer_table_name
        const scorerSrNo = agentResponse?.agent1?.tracking?.scorer_sr_no
        const formData = new FormData()
        formData.append('uplifted_story_text', JSON.stringify(data?.scorer_response?.data) || {})
        formData.append("scorer_table_name", scorerTableName);
        formData.append("scorer_sr_no", scorerSrNo);


        abortControllerRef.current = new AbortController();
        const signal = abortControllerRef.current.signal;
        setFlowStatus((prev) =>
            prev.map((item) =>
                item.heading === 'Test Ideas Generation'
                    ? { ...item, status: 'Processing' }
                    : item.heading === 'Story Upliftment' ?
                        { ...item, status: 'Skipped' } :
                        item.heading === 'Story Evaluation' ?
                            { ...item, status: 'Completed' }

                            : item
            )
        );
        setEndpointError(false);
        setHardStop(false);
        test_case_scenario_creation(urlScenario, formData, signal).then((data) => {
            console.log(data)
            if (data.success) {
                setFlowStatus((prev) =>
                    prev.map((item) =>
                        item.heading === 'Test Ideas Generation'
                            ? { ...item, status: 'Expert Co-Authoring' }

                            : item
                    )
                );
                setLatestStep("")
                setAgentResponse({ ...agentResponse, agent3: data })
                setChats(prev => {
                    if (prev.length === 0) return prev;
                    // const lastIdx = prev.length - 1;
                    // const updatedLast = { ...prev[lastIdx], step: 'step2' };
                    let obj = {
                        id: `resp-${Date.now()}`,
                        sentByMe: false,
                        msg: data,
                        fileName:
                            (data?.excel_json_data || []).find(o => o?.Module != null)
                                ? data?.excel_json_data.find(o => o?.Module != null).Module.replace(/ /g, "") + '_' : "",
                        step: 'step3'
                    }
                    setMsgLoading(false);
                    setLoadingIntermediate(false);
                    setLoadingMsg('');
                    return [...prev, obj];
                });
            } else {
                setLatestStep("step1")
                setMsgLoading(false);
                setLoadingIntermediate(false);
                setLoadingMsg('');
                setEndpointError(true);
                setFlowStatus((prev) =>
                    prev.map((item) =>
                        item.heading === 'Test Ideas Generation'
                            ? { ...item, status: 'Failed' }

                            : item
                    )
                );
            }

        }, err => {
            setLatestStep("step1")
            setMsgLoading(false);
            setLoadingIntermediate(false);
            setLoadingMsg('');
            setEndpointError(true);
            setFlowStatus((prev) =>
                prev.map((item) =>
                    item.heading === 'Test Ideas Generation'
                        ? { ...item, status: 'Failed' }

                        : item
                )
            );
        })
    }




    const handleDownload = async (downloadUrl, file__name) => {
        setDownloadStatus(true);

        try {
            if (!downloadUrl) {
                console.error('No download URL provided');
                showAlert('No download URL Available', 'error');
                setDownloadStatus(false);
                return;
            }

            // --------- Chromium path: Save As with cancel detection ---------
            if ('showSaveFilePicker' in window) {
                // Fetch the file (you can move this *after* Save As if you prefer)
                const res = await fetch(downloadUrl, { method: 'GET' });
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                const blob = await res.blob();

                // Derive filename from Content-Disposition or URL, keep your override logic
                const cd = res.headers.get('Content-Disposition') || '';
                const match = cd.match(/filename\*?=(?:UTF-8'')?["']?([^"';]+)["']?/i);
                const fromHeader = match ? decodeURIComponent(match[1]) : '';
                const fromUrl = downloadUrl.split('/').pop() || '';
                const fallbackName = 'download';
                const originalName = fromHeader || fromUrl || fallbackName;

                const ext = originalName.includes('.') ? '.' + originalName.split('.').pop() : '';
                const filename = file__name ? file__name + ext : originalName;

                // Ask the user where to save (Cancel throws AbortError)
                let fileHandle;
                try {
                    fileHandle = await window.showSaveFilePicker({
                        suggestedName: filename,
                        types: [
                            {
                                description: 'File',
                                // Use a generic accept; you can map real MIME if you know it
                                accept: { '*/*': [ext || '.bin'] },
                            },
                        ],
                    });
                } catch (e) {
                    if (e?.name === 'AbortError') {
                        // User clicked Cancel in Save As
                        showAlert('Download cancelled', 'error');
                        setDownloadStatus(false);
                        return;
                    }
                    throw e;
                }

                // Write the blob to the chosen file
                const writable = await fileHandle.createWritable();
                try {
                    await writable.write(blob);
                    await writable.close();
                } catch (writeErr) {
                    try { await writable.abort(); } catch (_) { }
                    if (writeErr?.name === 'AbortError') {
                        showAlert('Download cancelled', 'error');
                        setDownloadStatus(false);
                        return;
                    }
                    throw writeErr;
                }
                setChats(prev => {
                    if (prev.length === 0) return prev;
                    const lastIdx = prev.length - 1;
                    const updatedLast = { ...prev[lastIdx], step: 'step4' };
                    return [...prev.slice(0, lastIdx), updatedLast];
                });
                showAlert('File saved successfully', 'success');
                setDownloadStatus(false);
                return;
            }

            // --------- Fallback path (Safari/Firefox): offer download (no cancel signal) ---------
            const res = await fetch(downloadUrl, { method: 'GET' });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const blob = await res.blob();

            const cd = res.headers.get('Content-Disposition') || '';
            const match = cd.match(/filename\*?=(?:UTF-8'')?["']?([^"';]+)["']?/i);
            const fromHeader = match ? decodeURIComponent(match[1]) : '';

            const fromUrl = downloadUrl.split('/').pop() || '';
            const fallbackName = 'download';
            const originalName = fromHeader || fromUrl || fallbackName;

            const ext = originalName.includes('.') ? '.' + originalName.split('.').pop() : '';
            const filename = file__name ? file__name + ext : originalName;

            const blobUrl = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = blobUrl;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            a.remove();
            URL.revokeObjectURL(blobUrl);
            setChats(prev => {
                if (prev.length === 0) return prev;
                const lastIdx = prev.length - 1;
                const updatedLast = { ...prev[lastIdx], step: 'step4' };
                return [...prev.slice(0, lastIdx), updatedLast];
            });
            setDownloadStatus(false);
        } catch (err) {
            console.error('Download failed:', err);
            showAlert('Download failed. Please try again', 'error');
            setDownloadStatus(false);
        }
    };



    const handleFileDownload = (downloadUrl, file__name) => {
        setDownloadStatus(true)
        if (!downloadUrl) {
            console.error('No download URL provided');
            setDownloadStatus(false)
            return;
        }

        fetch(downloadUrl, {
            method: 'GET',
        })
            .then(async (res) => {
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                const blob = await res.blob();

                const cd = res.headers.get('Content-Disposition') || '';
                const match = cd.match(/filename\*?=(?:UTF-8'')?["']?([^"';]+)["']?/i);
                const fromHeader = match ? decodeURIComponent(match[1]) : '';

                const fromUrl = downloadUrl.split('/').pop() || '';
                const originalName = fromHeader || fromUrl || fallbackName;
                const ext = originalName.includes('.') ? '.' + originalName.split('.').pop() : '';
                const filename = file__name ? file__name + ext : originalName;

                const blobUrl = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = blobUrl;
                a.download = filename;
                document.body.appendChild(a);
                a.click();
                a.remove();
                URL.revokeObjectURL(blobUrl);
                setDownloadStatus(false)
            })
            .catch((err) => {
                console.error('Download failed:', err);
                showAlert(`Download failed. Please try again`, 'error');
                setDownloadStatus(false)
            });
    }

    const handleBDDDownload = (downloadUrl, file__name) => {
        setDownloadStatus(true);
        if (!downloadUrl) {
            console.error('No download URL provided');
            setDownloadStatus(false);
            return;
        }

        fetch(downloadUrl, { method: 'GET' })
            .then(async (res) => {
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                const blob = await res.blob();

                const cd = res.headers.get('Content-Disposition') || '';
                const match = cd.match(/filename\*?=(?:UTF-8'')?["']?([^"';]+)["']?/i);
                const fromHeader = match ? decodeURIComponent(match[1]) : '';

                const fromUrl = downloadUrl.split('/').pop() || '';
                const originalName = fromHeader || fromUrl || fallbackName;

                // 🔹 Extract extension from original filename
                const ext = originalName.includes('.')
                    ? '.' + originalName.split('.').pop()
                    : '';

                // 🔹 Use passed file__name but keep original extension
                const filename = file__name ? file__name + ext : originalName;

                const blobUrl = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = blobUrl;
                a.download = filename;   // 👈 renamed file with preserved extension
                document.body.appendChild(a);
                a.click();
                a.remove();
                URL.revokeObjectURL(blobUrl);

                setDownloadStatus(false);
            })
            .catch((err) => {
                console.error('Download failed:', err);
                showAlert(`Download failed. Please try again`, 'error');
                setDownloadStatus(false);
            });
    };


    const handleFileClick = () => {
        fileInputRef.current.click();
    };

    const handleFileChange = async (e) => {
        const files = Array.from(e.target.files);
        if (files.length > 0) {
            setUploadedFile(prevFiles => {
                const allFiles = [...prevFiles, ...files];
                const uniqueFiles = allFiles.filter(
                    (file, index, self) =>
                        index === self.findIndex(f => f.name === file.name && f.size === file.size)
                );
                return uniqueFiles;
            });
        }
    };

    const handleRemoveFile = (indexToRemove) => {
        setUploadedFile(prev => prev.filter((_, index) => index !== indexToRemove));
    };

    const [excelJsonData, setExcelJsonData] = useState('');
    const proceed = (value) => {
        console.log('BDD', value)
        setUndoSnapshot({
            chats,
            excelJsonData,
            msgLoading,
            loadingIntermediate,
            loadingMsg,
            openConfirmationModal
        });

        const userMessage = {
            id: Date.now().toString(),
            sentByMe: true,
            msg: '',
            step: 'step4',
            file: [],
        };
        setChats(prev => {
            if (prev.length === 0) return prev;
            const lastIdx = prev.length - 1;
            const updatedLast = { ...prev[lastIdx], step: '' };
            return [...prev.slice(0, lastIdx), updatedLast];
        });
        setChats(prev => [...prev, userMessage]);
        setExcelJsonData(JSON.stringify(value));
        setChats(prev => {
            if (prev.length === 0) return prev;
            const lastIdx = prev.length - 1;
            const updatedLast = { ...prev[lastIdx] };
            let obj = {
                id: `resp-${Date.now()}`,
                sentByMe: false,
                msg: '',
                step: 'step7'
            }
            setMsgLoading(false);
            setLoadingIntermediate(false);
            setLoadingMsg('');
            return [...prev.slice(0, lastIdx), updatedLast, obj];
        });

        setConfirmationModal(true);
        // setMsgLoading(true);
        // setLoadingIntermediate(true);
        // const urlScenario = `${BASE_URL1}/test_case_gen_v2/testcase_bdd_generation_api`;
        // const formData = new FormData();
        // formData.append('excel_json_data', JSON.stringify(value));
        // formData.append('bdd_flag', generateBDD);
        // BDDCreation(urlScenario,formData)

    }

    const proceedToGenerateScenario = (value, skip = false) => {
        console.log(value)
        setLoadingMsg('Generating test ideas based on the defined acceptance criteria and mapping associated functions to assess potential risks and impacts')
        setMsgLoading(true);
        setLoadingIntermediate(true);
        const urlScenario = `${BASE_URL1}/testcases/scenario/generate`;
        const formData1 = new FormData();

        formData1.append('uplifted_story_text', JSON.stringify(skip ? agentResponse?.agent1?.data?.scorer_response?.data : agentResponse?.agent2?.data?.final_uplifted_story || {}));

        formData1.append('scorer_table_name', agentResponse?.agent2?.tracking?.scorer_table_name);
        formData1.append('scorer_sr_no', agentResponse?.agent2?.tracking?.scorer_sr_no);
        if (uploadedFile.length != 0) {
            uploadedFile.map(file => (
                formData1.append('images', file)
            ))
        }
        handleTestCaseCreation(urlScenario, formData1)


    }

    const handleUpload = () => {
        fileInputRef1.current.click();
    };

    const handleuploadUplift = () => {
        fileInputRef2.current.click();
    }


    const uploadAndProceed = async (e) => {
        setUndoSnapshot({
            chats,
            excelJsonData,
            msgLoading,
            loadingIntermediate,
            loadingMsg,
            openConfirmationModal,
            uploadedTestScenario
        });
        const files = e;
        console.log(files, 'reupload')
        const userMessage = {
            id: Date.now().toString(),
            sentByMe: true,
            msg: '',
            step: 'step4',
            file: files && [{
                name: files.name,
                url: URL.createObjectURL(files),
                type: files.type
            }],
        };
        setTestScenerio(files)
        setChats(prev => {
            if (prev.length === 0) return prev;
            const lastIdx = prev.length - 1;
            const updatedLast = { ...prev[lastIdx], step: '' };
            return [...prev.slice(0, lastIdx), updatedLast];
        });
        setChats(prev => [...prev, userMessage]);
        setConfirmationModal(true);


    };

    const BDDConfirmation = (value) => {
        console.log(value)
        if (value == 'yes') {

            setGenerateBDD(true);
            setConfirmationModal(false);

            setOpenBDD(true);


        } else {
            setConfirmationModal(false);
            setGenerateBDD(false);
            generateDocument1([], false);

        }
    }
    const generateDocument = (file) => {
        console.log(BDDFile)
        console.log('BDD', uploadedTestScenario)
        setMsgLoading(true);
        setLoadingIntermediate(true);
        const urlScenario = `${BASE_URL1}/testcases/bdd/generate`;
        const formData = new FormData();
        // formData.append('excel_file', file);
        formData.append('bdd_flag', generateBDD);

        // formData.append('excel_json_data', '');

        formData.append('excel_json_data', JSON.stringify(agentResponse?.agent3?.excel_json_data || {}));
        formData.append('scorer_table_name', agentResponse?.agent3?.tracking?.scorer_table_name);
        formData.append('scorer_sr_no', agentResponse?.agent3?.tracking?.scorer_sr_no);
        formData.append('tc_table_name', agentResponse?.agent3?.tracking?.tc_table_name);
        formData.append('tc_sr_no', agentResponse?.agent3?.tracking?.tc_sr_no);
        if (BDDFile.length != 0) {
            BDDFile.map(file => (
                formData.append('images', file)
            ))
        }
        BDDCreation(urlScenario, formData)

    }

    const generateDocument1 = (bddfile, bddFlag) => {
        setLoadingMsg(
            `Generating Test Cases${bddFlag ? ' & BDD' : ''} based on the Test Ideas${bddfile.length != 0 ? ' & Additional Context Provided' : ''}`
        );
        setMsgLoading(true);
        setLoadingIntermediate(true);
        const urlScenario = `${BASE_URL1}/testcases/bdd/generate`;
        const formData = new FormData();
        if (excelJsonData != '') {
            formData.append('excel_json_data', excelJsonData);
        } else {
            formData.append('excel_file', uploadedTestScenario);
        }

        formData.append('bdd_flag', bddFlag);
        // formData.append('excel_json_data', JSON.stringify(agentResponse?.agent3?.excel_json_data || {}));
        formData.append('scorer_table_name', agentResponse?.agent3?.tracking?.scorer_table_name || '');
        formData.append('scorer_sr_no', agentResponse?.agent3?.tracking?.scorer_sr_no || '');
        formData.append('tc_table_name', agentResponse?.agent3?.tracking?.tc_table_name || '');
        formData.append('tc_sr_no', agentResponse?.agent3?.tracking?.tc_sr_no | '');
        if (bddfile.length != 0) {
            bddfile.map(file => (
                formData.append('images', file)
            ))
        }
        BDDCreation(urlScenario, formData)

    }

    const retryLastBDDCreation = () => {
        if (!lastBDDCallRef.current) return;
        const { url, payload } = lastBDDCallRef.current;
        setMsgLoading(true);
        setLoadingIntermediate(true);
        BDDCreation(url, payload)
    }



    const BDDCreation = (url, payload) => {
        abortControllerRef.current = new AbortController();
        const signal = abortControllerRef.current.signal;

        setFlowStatus((prev) =>
            prev.map((item) =>
                item.heading === 'BDD Scenarios & Test Case Generation'
                    ? { ...item, status: 'Processing' }
                    : item.heading === 'Test Ideas Generation' ?
                        { ...item, status: 'Completed' }
                        : item
            )
        );


        lastBDDCallRef.current = {
            url,
            payload
        };


        setChats(prev => {
            if (prev.length === 0) return prev;
            const lastIdx = prev.length - 1;
            const updatedLast = { ...prev[lastIdx], step: 'step' };
            return [...prev.slice(0, lastIdx), updatedLast];
        });

        setHardStop(false);
        setEndpointError(false);
        setBDDError(false);
        test_case_scenario_creation(url, payload, signal).then((data) => {
            console.log(data)
            if (data.success) {

                setFlowStatus((prev) =>
                    prev.map((item) => {
                        if (item.heading !== 'BDD Scenarios & Test Case Generation') return item;




                        if (!generateBDD) {
                            return { ...item, status: 'Completed' };
                        }

                        const bddResponse = data?.data?.bdd_response;

                        if (bddResponse == null) {
                            return { ...item, status: 'Completed' };
                        }

                        return bddResponse.success
                            ? { ...item, status: 'Completed' }
                            : { ...item, status: 'Failed' };

                    })
                );



                setChats(prev => {
                    if (prev.length === 0) return prev;
                    const lastIdx = prev.length - 1;
                    const updatedLast = { ...prev[lastIdx] };
                    let obj = {
                        id: `resp-${Date.now()}`,
                        sentByMe: false,
                        msg: data,
                        fileName:
                            data.data?.test_case_generation_data?.generated_test_cases?.find(o => o?.module != null && o?.module != "")
                                ? data.data?.test_case_generation_data?.generated_test_cases?.find(o => o?.module != null && o?.module != "").module.replace(/ /g, "") + '_' : "",
                        step: 'step6'
                    }
                    setMsgLoading(false);
                    setLoadingIntermediate(false);
                    setLoadingMsg('');
                    return [...prev.slice(0, lastIdx), updatedLast, obj];
                });
            } else {
                setChats(prev => {
                    if (prev.length === 0) return prev;
                    const lastIdx = prev.length - 1;
                    const updatedLast = { ...prev[lastIdx] };
                    let obj = {
                        id: `resp-${Date.now()}`,
                        sentByMe: false,
                        msg: data,
                        step: 'step6'
                    }
                    setMsgLoading(false);
                    setLoadingIntermediate(false);
                    setLoadingMsg('');
                    setEndpointError(true);
                    setBDDError(true);
                    setFlowStatus((prev) =>
                        prev.map((item) =>
                            item.heading === 'BDD Scenarios & Test Case Generation'
                                ? { ...item, status: 'Failed' }

                                : item
                        )
                    );
                    return [...prev.slice(0, lastIdx), updatedLast, obj];
                });
            }

        }, err => {
            setMsgLoading(false);
            setLoadingIntermediate(false);
            setLoadingMsg('');
            setEndpointError(true);
            setBDDError(true);
            setFlowStatus((prev) =>
                prev.map((item) =>
                    item.heading === 'BDD Scenarios & Test Case Generation'
                        ? { ...item, status: 'Failed' }

                        : item
                )
            );
        })
    }

    const toggleChange = (event) => {
        console.log(event.target.checked)
        setGenerateBDD(event.target.checked);
    };

    const clearSelection = () => {
        console.log('ddd')
        setValue('')
        setPlaceholder('')
    }

    const reupload = () => {
        fileInputRef3.current.click();
    }

    const handleScreenshotUpload = () => {
        fileInputRef4.current.click();
    }

    const handleReupload = (e) => {
        const files = e.target.files[0];
        fileInputRef3.current.value = "";
        console.log(chats)
        if (chats[chats.length - 2].step == 'step8') {
            uploadUplift(files)
        }
        if (chats[chats.length - 1].step == 'step4') {
            console.log('last step')
            uploadAndProceed(files)
        }
    }

    const uploadBDDAttachment = (e) => {
        console.log(chats)
        const files = Array.from(e);
        console.log(files)
        if (files.length > 0) {
            files.map((file) => {
                let index = chats.findIndex((value) => value.step === 'step4' && value.sentByMe === true);
                console.log(index)
                if (index != -1) {
                    chats[index].file.push({
                        name: file.name,
                        url: URL.createObjectURL(file),
                        type: file.type
                    })
                } else {
                    const userMessage = {
                        id: Date.now().toString(),
                        sentByMe: true,
                        msg: '',
                        step: 'step4',
                        file: files && [{
                            name: file.name,
                            url: URL.createObjectURL(file),
                            type: file.type
                        }],
                    };
                    setTestScenerio(files)
                    setChats(prev => {
                        if (prev.length === 0) return prev;
                        const lastIdx = prev.length - 1;
                        const updatedLast = { ...prev[lastIdx], step: '' };
                        return [...prev.slice(0, lastIdx), updatedLast];
                    });
                }

            })

            setBDDFile(prevFiles => {
                const allFiles = [...prevFiles, ...files];
                const uniqueFiles = allFiles.filter(
                    (file, index, self) =>
                        index === self.findIndex(f => f.name === file.name && f.size === file.size)
                );
                return uniqueFiles;
            });
            setGenerateBDD(true);
            generateDocument1(files, true)

        } else {
            showAlert(`Please select atlease one image to proceed`, 'error');
        }
    }

    const sample = () => {
        console.log('sample')
        setChats(prev => {
            const lastIdx = prev.length - 1;
            const updatedLast = { ...prev[lastIdx] };
            let obj = {
                id: `resp-${Date.now()}`,
                sentByMe: false,
                msg: '',
                step: 'step4'
            }
            return [...prev, obj];
        });
    }

    const getIconByExt = (filename = '') => {
        const ext = filename.includes('.') ? filename.split('.').pop().toLowerCase() : '';
        const icons = {
            txt,
            xls,
            xlsx: xls,
            png: image,
            jpg: image,
            jpeg: image,
        };
        return icons[ext];
    };

    const generate = (files) => {
        console.log(files)
        setOpenBDD(false);
        files.map((file) => {
            let index = chats.findIndex((value) => value.step === 'step4' && value.sentByMe === true);
            console.log(index)
            if (index != -1) {
                chats[index].file.push({
                    name: file.name,
                    url: URL.createObjectURL(file),
                    type: file.type
                })
            } else {
                const userMessage = {
                    id: Date.now().toString(),
                    sentByMe: true,
                    msg: '',
                    step: 'step4',
                    file: files && [{
                        name: file.name,
                        url: URL.createObjectURL(file),
                        type: file.type
                    }],
                };
                setTestScenerio(files)
                setChats(prev => {
                    if (prev.length === 0) return prev;
                    const lastIdx = prev.length - 1;
                    const updatedLast = { ...prev[lastIdx], step: '' };
                    return [...prev.slice(0, lastIdx), updatedLast];
                });
            }

        })

        setBDDFile(prevFiles => {
            const allFiles = [...prevFiles, ...files];
            const uniqueFiles = allFiles.filter(
                (file, index, self) =>
                    index === self.findIndex(f => f.name === file.name && f.size === file.size)
            );
            return uniqueFiles;
        });
        setGenerateBDD(true);
        generateDocument1(files, true)
    }

    const skipBDD = () => {
        setGenerateBDD(true);
        setBDDWithoutImage(true);
        console.log('skip');
        setOpenBDD(false);
        generateDocument1([], true);
    }

    const undoProceed = () => {
        if (!undoSnapshot) return;

        setChats(undoSnapshot.chats);
        setExcelJsonData(undoSnapshot.excelJsonData);
        setMsgLoading(undoSnapshot.msgLoading);
        setLoadingIntermediate(undoSnapshot.loadingIntermediate);
        setLoadingMsg(undoSnapshot.loadingMsg);
        setConfirmationModal(undoSnapshot.openConfirmationModal);
        undoSnapshot?.uploadedTestScenario && setTestScenerio(undoSnapshot.uploadedTestScenario)

        setUndoSnapshot(null);
    };

    return (
        <>
            <div>
                <div className='header' style={{ margin: '-10px' }}>
                    <div className='d-flex align-items-center justify-content-between w-100'>
                        <div className='d-flex align-items-center'>
                            <div className='back-outline me-3'>
                                <ReactSVG className='header-icon cursor-pointer' src={back} onClick={() => {
                                    backToHome();
                                    dispatch(setSelectedTestAgentDetails({}));
                                }} />
                            </div>
                            <div>Story to Design QE Workflow</div>

                        </div>
                        {/* {chats.length == 0 && < div >
                            <FormGroup>
                                <FormControlLabel control={<Switch
                                    checked={impactedPathFlag}
                                    onChange={(e) => setImpactedPathFlag(e.target.checked)} />} label="Impacted Path" />
                            </FormGroup>
                        </div>
                        } */}


                    </div>

                </div>
                {chats.length !== 0 && <div style={{ margin: '-10px', padding: '12px', }}>
                    <div className=''>
                        <StatusDiagram flowChart={flowStatus} generateBDD={generateBDD} />
                    </div>
                </div>
                }


                <div className="">
                    <div className="chatComponent" style={{ maxWidth: 'none', marginTop: '15px', }} >
                        {chats.length == 0 ?
                            (
                                <div className='landingPage' style={{ overflow: 'auto', maxHeight: '60vh' }}>
                                    <div className='className="w-full max-w-full p-0 m-0"' >
                                        <LandingPage steps={landingPageSteps}></LandingPage>
                                    </div>
                                    <div className='landingMessage title text-center mt-4'>
                                        Hi <b>{userName}</b>, Provide any one: Story ID or Story Text <br />

                                        <div className='actions my-3'>

                                        </div>
                                    </div>
                                </div>
                            ) : (
                                <div className='agent-messages' style={{ margin: '0 auto', maxHeight: 'none', height: `calc(100vh - ${collapsed ? 250 : 330}px)`, transition: 'height 500ms ease', }}>


                                    <div
                                        ref={scrollContainerRef}
                                        style={{
                                            overflowY: "auto",
                                            scrollBehavior: "smooth", // CSS smooth for user-initiated scroll too
                                        }}
                                    >



                                        {chats.map((chat, index) =>
                                            <div className='pt-1'>
                                                <div className='' key={chat.id} >
                                                    {chat.sentByMe ? (
                                                        <div className=''>
                                                            <div className='d-grid justify-content-end'>
                                                                {chat.file &&
                                                                    (
                                                                        Array.isArray(chat.file) ? (


                                                                            (() => {
                                                                                const rows = [];
                                                                                let imageBuffer = [];

                                                                                chat.file.forEach((file, index) => {
                                                                                    const isImage = getIconByExt(file.name) === image;

                                                                                    if (isImage) {
                                                                                        imageBuffer.push(file);

                                                                                        if (imageBuffer.length === 3) {
                                                                                            rows.push({ type: "imageRow", files: imageBuffer });
                                                                                            imageBuffer = [];
                                                                                        }
                                                                                    } else {

                                                                                        if (imageBuffer.length > 0) {
                                                                                            rows.push({ type: "imageRow", files: imageBuffer });
                                                                                            imageBuffer = [];
                                                                                        }

                                                                                        rows.push({ type: "file", file });
                                                                                    }
                                                                                });


                                                                                if (imageBuffer.length > 0) {
                                                                                    rows.push({ type: "imageRow", files: imageBuffer });
                                                                                }

                                                                                let imageHeaderShown = false;

                                                                                return rows.map((row, rowIndex) => {
                                                                                    if (row.type === "imageRow") {

                                                                                        const showHeader = !imageHeaderShown;
                                                                                        imageHeaderShown = true;

                                                                                        return (
                                                                                            <React.Fragment key={rowIndex}>
                                                                                                {showHeader && (

                                                                                                    <div className='intermediate-msgs  p-2 mb-1 intermediate-msg"' style={{ textAlign: 'end' }}>
                                                                                                        Below are the attached image files for BDD Generation
                                                                                                    </div>
                                                                                                )}

                                                                                                <Box

                                                                                                    sx={{
                                                                                                        display: "flex",
                                                                                                        padding: "4px",

                                                                                                        justifySelf: "end",
                                                                                                        width: "auto"
                                                                                                    }}
                                                                                                >
                                                                                                    <Box
                                                                                                        sx={{
                                                                                                            display: "inline-flex",
                                                                                                            gap: 2,
                                                                                                            marginLeft: "auto",
                                                                                                            maxWidth: '50vw'



                                                                                                        }}
                                                                                                    >
                                                                                                        {row.files.map((file, index) => (
                                                                                                            <Box
                                                                                                                className="sender"
                                                                                                                key={index}
                                                                                                                sx={{
                                                                                                                    display: "flex",
                                                                                                                    alignItems: "center",
                                                                                                                    gap: 1,
                                                                                                                    minWidth: 0,
                                                                                                                }}
                                                                                                            >
                                                                                                                <img
                                                                                                                    className="me-2"
                                                                                                                    src={getIconByExt(file.name)}
                                                                                                                    width={20}
                                                                                                                    alt="story-id"
                                                                                                                />
                                                                                                                <Tooltip
                                                                                                                    title={<Box sx={{ p: 0.5, maxWidth: 300 }}>

                                                                                                                        <Typography variant="body2">
                                                                                                                            {file.name}
                                                                                                                        </Typography>

                                                                                                                    </Box>}
                                                                                                                    arrow
                                                                                                                    placement="top"
                                                                                                                >
                                                                                                                    <Box
                                                                                                                        sx={{
                                                                                                                            overflow: "hidden",
                                                                                                                            textOverflow: "ellipsis",
                                                                                                                            whiteSpace: "nowrap",
                                                                                                                            minWidth: 0,
                                                                                                                            flex: 1,
                                                                                                                            cursor: 'default'
                                                                                                                        }}
                                                                                                                    >
                                                                                                                        {file.name}
                                                                                                                    </Box>
                                                                                                                </Tooltip>
                                                                                                            </Box>
                                                                                                        ))}
                                                                                                    </Box>
                                                                                                </Box>

                                                                                            </React.Fragment>

                                                                                        );
                                                                                    }


                                                                                    return (
                                                                                        <Box
                                                                                            key={rowIndex}
                                                                                            className="sender"
                                                                                            sx={{
                                                                                                display: "flex",
                                                                                                padding: "8px",
                                                                                                marginTop: "5px",
                                                                                                marginBottom: "5px",
                                                                                                justifySelf: "end",
                                                                                                width: "auto"
                                                                                            }}
                                                                                        >
                                                                                            <Box
                                                                                                sx={{
                                                                                                    display: "inline-flex",
                                                                                                    alignItems: "center",
                                                                                                    gap: 1,
                                                                                                    marginLeft: "auto"
                                                                                                }}
                                                                                            >
                                                                                                <img
                                                                                                    className="me-2"
                                                                                                    src={getIconByExt(row.file.name)}
                                                                                                    width={20}
                                                                                                    alt="story-id"
                                                                                                />
                                                                                                <div>{row.file.name}</div>
                                                                                            </Box>
                                                                                        </Box>

                                                                                    );
                                                                                });

                                                                            })()






                                                                        ) :
                                                                            (
                                                                                <Box
                                                                                    className='sender'
                                                                                    sx={{
                                                                                        display: 'flex',
                                                                                        alignItems: 'center',
                                                                                        gap: 1,
                                                                                        padding: '8px',
                                                                                        marginTop: '5px',
                                                                                        marginBottom: '5px'
                                                                                    }}
                                                                                >
                                                                                    <img className='me-2' src={getIconByExt(chat.file?.name)} width={20} alt='story-id' />
                                                                                    {/* <img className='me-2' src={chat.step == 'step4' ? xls : txt} width={20} alt='story-id' /> */}
                                                                                    <div>{chat.file.name}</div>
                                                                                </Box>
                                                                            ))}


                                                            </div>
                                                            <div className='d-flex justify-content-end'>
                                                                {chat.msg != '' &&
                                                                    <div className='sender mb-3 position-relative' style={{ maxWidth: '75%' }}>
                                                                        <img className='me-2' src={idPng} width={20} alt='story-id' />{chat.msg}
                                                                    </div>
                                                                }
                                                            </div>
                                                        </div>
                                                    ) : (
                                                        <div className='tc_output' style={{ marginBottom: '12px', marginTop: '10px' }}>
                                                            {(chat.step == 'step1' || chat.step == 'step2' || chat.step == 'step5' || chat.step == 'step8') &&
                                                                <>
                                                                    <ScorerAgentResponse
                                                                        agent={chat.step}
                                                                        agentTitle={chat?.msg?.data?.scorer_response?.data?.title}
                                                                        agentDescription={chat?.msg?.data?.scorer_response?.data?.description}
                                                                        msg={{
                                                                            invest: chat?.msg?.data?.scorer_response?.stage1_result?.invest,
                                                                            iso: chat?.msg?.data?.scorer_response?.stage1_result?.iso,
                                                                            hard_stops_detected:
                                                                                chat?.msg?.data?.scorer_response?.stage1_result?.hard_stops_detected,
                                                                            summary:
                                                                                chat?.msg?.data?.scorer_response?.stage2_result?.summary,
                                                                            recommendations:
                                                                                chat?.msg?.data?.scorer_response?.stage2_result?.recommendations,
                                                                            intervention: chat?.msg?.data?.scorer_response?.stage2_result?.user_intervention_required_for
                                                                        }}

                                                                    />

                                                                    {(chat.step == "step1" && latestStep == "step1")
                                                                        && <>
                                                                            <Button className='me-4'
                                                                                variant="contained"
                                                                                sx={{ borderRadius: '100px !important' }} onClick={() => callUpliftAgent(chat?.msg?.data?.issue_id)}> Refine Story </Button>

                                                                            <Button className='me-4'
                                                                                variant="outlined"
                                                                                sx={{ borderRadius: '100px !important' }} onClick={() => handleTestCaseCreationWithSkip(chat?.msg?.data)}> Proceed To Test Ideas </Button>

                                                                        </>
                                                                    }



                                                                    {(chat.step == "step2" || chat.step == "step5" || chat.step == "step8") &&
                                                                        <>
                                                                            <div ref={bottomSentinelRef} />
                                                                            <UpliftAgentResponse
                                                                                upliftResponse={chat?.msg?.data}
                                                                                impactedPaths={chat?.msg}
                                                                            />
                                                                        </>

                                                                    }




                                                                    {(chat.step == "step2" || chat.step == "step5" || chat.step == "step8") && <><Box
                                                                        className='sender'
                                                                        sx={{
                                                                            display: 'flex',
                                                                            alignItems: 'center',
                                                                            gap: 1,
                                                                            padding: '8px',
                                                                            marginTop: '5px',
                                                                            marginBottom: '5px',
                                                                            width: 'fit-content'
                                                                        }}
                                                                    >
                                                                        <img className='me-2' src={txt} width={20} alt='story-id' />
                                                                        <div>{chat.fileName + userInput + '_UpliftedStory'}</div>

                                                                    </Box>
                                                                        {latestStep !== "step2" && <div className='mb-3'>
                                                                            <Button
                                                                                variant="outlined"
                                                                                sx={{ borderRadius: '100px !important' }}
                                                                                onClick={() => handleFileDownload(chat.msg.data.download_url, chat.fileName + userInput + '_uplifted_story')}
                                                                            >
                                                                                Download
                                                                            </Button>
                                                                        </div>
                                                                        }
                                                                    </>
                                                                    }



                                                                    {(chat.step == 'step2' && latestStep == "step2") &&
                                                                        <div className='mb-3'>
                                                                            <Button
                                                                                className='me-4'
                                                                                type="submit"
                                                                                variant="contained"
                                                                                sx={{ borderRadius: '100px !important' }}
                                                                                onClick={() => proceedToGenerateScenario(chat.msg.data.uplifted_story_text)}
                                                                            >
                                                                                Skip Review and Proceed
                                                                            </Button>
                                                                            <Button
                                                                                className='me-4'
                                                                                variant="outlined"
                                                                                sx={{ borderRadius: '100px !important' }}
                                                                                onClick={() => handleupliftDownload(chat.msg.data.download_url, chat.fileName + userInput + '_uplifted_story')}
                                                                            >
                                                                                {downloadStatus ? <CircularProgress className='me-2' size={18} sx={{ color: '#fff' }} /> : 'Download for Review'}
                                                                            </Button>
                                                                            <Button
                                                                                className='float-end'
                                                                                type="submit"
                                                                                variant="outlined"
                                                                                sx={{ borderRadius: '100px !important' }}
                                                                                onClick={() => proceedToGenerateScenario(chat.msg.data.uplifted_story_text, true)}
                                                                            >
                                                                                Skip Uplift & Proceed to Test Ideas
                                                                            </Button>
                                                                        </div>
                                                                    }


                                                                    {(chat.step == 'step5' && latestStep == "step2") &&
                                                                        <div className='mb-3'>
                                                                            <Button
                                                                                className='me-4'
                                                                                variant="contained"
                                                                                sx={{ borderRadius: '100px !important' }}
                                                                                onClick={() => handleuploadUplift()}
                                                                            >
                                                                                Upload & Proceed
                                                                            </Button>
                                                                            <input
                                                                                type="file"
                                                                                ref={fileInputRef2}
                                                                                style={{ display: 'none' }}
                                                                                onChange={(e) => uploadUplift(e.target.files[0])}
                                                                            />
                                                                            <Button
                                                                                type="submit"
                                                                                variant="outlined"
                                                                                sx={{ borderRadius: '100px !important' }}
                                                                                onClick={() => proceedToGenerateScenario(chat.msg.data.uplifted_story_text)}
                                                                            >
                                                                                No Change, Proceed
                                                                            </Button>
                                                                            <Button
                                                                                className='float-end'
                                                                                type="submit"
                                                                                variant="outlined"
                                                                                sx={{ borderRadius: '100px !important' }}
                                                                                onClick={() => proceedToGenerateScenario(chat.msg.data.uplifted_story_text, true)}
                                                                            >
                                                                                Skip Uplift & Proceed to Test Ideas
                                                                            </Button>
                                                                        </div>
                                                                    }



                                                                </>
                                                            }
                                                            {(chat.step == 'step3' || chat.step == 'step4' || chat.step == "") &&
                                                                <div>
                                                                    <div ref={bottomSentinelRef} />
                                                                    <div className='intermediate-msgs  p-2 mb-1 intermediate-msg" ' style={{ paddingBottom: '0' }}>
                                                                        <p style={{ marginBottom: '0', paddingBottom: '0' }}>
                                                                            Generating test ideas based on the defined acceptance criteria
                                                                        </p>
                                                                        <p style={{ marginBottom: '0', paddingBottom: '0' }}>
                                                                            Mapping associated functions to assess potential risks and impacts
                                                                        </p>
                                                                    </div>

                                                                    <div className='intermediate-msgs  p-2 mb-1 intermediate-msg"'>

                                                                        Test Scenario Matrix is ready for review,
                                                                        you can download the file below
                                                                    </div>



                                                                    <Box
                                                                        className='sender'
                                                                        sx={{
                                                                            display: 'flex',
                                                                            alignItems: 'center',
                                                                            gap: 1,
                                                                            padding: '8px',
                                                                            marginTop: '5px',
                                                                            marginBottom: '5px',
                                                                            width: 'fit-content'
                                                                        }}
                                                                    >
                                                                        <img className='me-2' src={xls} width={20} alt='story-id' />
                                                                        {/* <div>{chat.msg?.download_url?.split('/')[chat.msg?.download_url?.split('/').length - 1]}</div> */}
                                                                        <div>{Selectedvalue == 'storyId' ? chat.fileName + userInput + '_TestScenarioMatrix' : '' + chat.fileName + 'test_scenario_matrix'}</div>
                                                                    </Box>


                                                                </div>
                                                            }
                                                            {chat.step == 'step3' &&
                                                                <div>

                                                                    <Button
                                                                        className='me-4'
                                                                        variant="contained"
                                                                        sx={{ borderRadius: '100px !important' }}
                                                                        onClick={() => handleDownload(chat.msg.download_url, Selectedvalue == 'storyId' ? chat.fileName + userInput + '_test_scenario_matrix' : '' + chat.fileName + 'test_scenario_matrix')}
                                                                    >
                                                                        {downloadStatus ? <CircularProgress className='me-2' size={18} sx={{ color: '#fff' }} /> : 'Download for Review'}
                                                                    </Button>
                                                                    <Button
                                                                        type="submit"
                                                                        variant="outlined"
                                                                        sx={{ borderRadius: '100px !important' }}
                                                                        onClick={() => proceed(chat.msg.excel_json_data)}
                                                                    >
                                                                        Skip Review and Proceed
                                                                    </Button>
                                                                </div>
                                                            }

                                                            {chat.step == 'step4' &&
                                                                <div>
                                                                    <Button
                                                                        className='me-4'
                                                                        variant="contained"
                                                                        sx={{ borderRadius: '100px !important' }}
                                                                        onClick={handleUpload}
                                                                    >
                                                                        Upload & Proceed
                                                                    </Button>
                                                                    <input
                                                                        type="file"
                                                                        ref={fileInputRef1}
                                                                        style={{ display: 'none' }}
                                                                        onChange={(e) => uploadAndProceed(e.target.files[0])}
                                                                    />
                                                                    <Button
                                                                        type="submit"
                                                                        variant="outlined"
                                                                        sx={{ borderRadius: '100px !important' }}
                                                                        onClick={() => proceed(chat.msg.excel_json_data)}
                                                                    >
                                                                        No Change, Proceed
                                                                    </Button>
                                                                </div>
                                                            }
                                                            {chat.step == "" &&
                                                                <div>
                                                                    <Button
                                                                        type="submit"
                                                                        variant="outlined"
                                                                        sx={{ borderRadius: '100px !important' }}
                                                                        onClick={() => handleFileDownload(chat.msg.download_url, Selectedvalue == 'storyId' ? chat.fileName + userInput + '_test_scenario_matrix' : '' + chat.fileName + 'test_scenario_matrix')}
                                                                    >
                                                                        Download
                                                                    </Button>
                                                                    <div className='intermediate-msgs  p-2 mb-1 mt-2 intermediate-msg"'><p> Next up: Execution-ready test cases.<br />
                                                                    </p>
                                                                    </div>
                                                                </div>
                                                            }
                                                            {chat.step == 'step6' &&

                                                                <>
                                                                    <div ref={bottomSentinelRef} />
                                                                    {chat.msg.success && (
                                                                        <>
                                                                            {chat.msg.success}
                                                                            <div className='intermediate-msgs  p-2 mb-1 intermediate-msg'>
                                                                                Generating Test Cases {generateBDD && '& BDD'}  based on the Test Ideas {generateBDD && !BDDWithoutImage && '& Additional Context Provided'}


                                                                            </div>
                                                                            <div className='intermediate-msgs  p-2 mb-1 intermediate-msg" '>
                                                                                Here is your Test Case  {generateBDD ? '& BDD Feature File.' : ''}
                                                                            </div>
                                                                            <Box
                                                                                className='sender'
                                                                                sx={{
                                                                                    display: 'flex',
                                                                                    alignItems: 'center',
                                                                                    gap: 1,
                                                                                    padding: '8px',
                                                                                    marginTop: '5px',
                                                                                    marginBottom: '5px',
                                                                                    width: 'fit-content'
                                                                                }}
                                                                            >
                                                                                <img className='me-2' src={xls} width={20} alt='story-id' />
                                                                                <div>{Selectedvalue == 'storyId' ? chat.fileName + userInput + '_TestCase' : '' + chat.fileName + 'TestCase'}</div>
                                                                            </Box>
                                                                            {/* <div className='mb-3'>
                                                                            <Button
                                                                                type="submit"
                                                                                variant="outlined"
                                                                                sx={{ borderRadius: '100px !important' }}
                                                                                onClick={() => handleBDDDownload(chat.msg?.data?.test_case_generation_excel_download_url, Selectedvalue == 'storyId' ? chat.fileName + userInput + '_Test_Case' : '' + chat.fileName + 'Test_Case')}
                                                                            >
                                                                                Download
                                                                            </Button>
                                                                        </div> */}

                                                                            {chat.msg?.data?.bdd_response?.success &&
                                                                                (
                                                                                    <>
                                                                                        {/* <div className='mb-4 downloadbleFile d-inline-block ps-2' onClick={() => handleBDDDownload(chat.msg?.data?.bdd_response?.download_urls?.feature, Selectedvalue == 'storyId' ? chat.fileName + userInput + '_Feature' : '' + chat.fileName + '_Feature')} >{Selectedvalue == 'storyId' ? chat.fileName + userInput + '_Feature' : '' + chat.fileName + '_Feature'}</div>
                                                                                    <br />
                                                                                    <div className='mb-4 downloadbleFile d-inline-block ps-2' onClick={() => handleBDDDownload(chat.msg?.data?.bdd_response?.download_urls?.iqe, Selectedvalue == 'storyId' ? userInput + '_Json' : '' + 'Json')} >
                                                                                        {Selectedvalue == 'storyId' ? userInput + '_Json' : '' + 'Json'}
                                                                                    </div> */}

                                                                                        <Box
                                                                                            className='sender'
                                                                                            sx={{
                                                                                                display: 'flex',
                                                                                                alignItems: 'center',
                                                                                                gap: 1,
                                                                                                padding: '8px',
                                                                                                marginTop: '5px',
                                                                                                marginBottom: '5px',
                                                                                                width: 'fit-content'
                                                                                            }}
                                                                                        >
                                                                                            <img className='me-2' src={feature} width={20} alt='story-id' />
                                                                                            <div>{Selectedvalue == 'storyId' ? chat.fileName + userInput + '_FeatureFile' : '' + chat.fileName + '_FeatureFile'}</div>
                                                                                        </Box>
                                                                                        <Box
                                                                                            className='sender'
                                                                                            sx={{
                                                                                                display: 'flex',
                                                                                                alignItems: 'center',
                                                                                                gap: 1,
                                                                                                padding: '8px',
                                                                                                marginTop: '5px',
                                                                                                marginBottom: '5px',
                                                                                                width: 'fit-content'
                                                                                            }}
                                                                                        >
                                                                                            <img className='me-2' src={txt} width={20} alt='story-id' />
                                                                                            <div> {Selectedvalue == 'storyId' ? userInput + '_Json' : '' + 'Json'}</div>
                                                                                        </Box>





                                                                                    </>
                                                                                )
                                                                            }
                                                                            <>
                                                                                <div>
                                                                                    <Button
                                                                                        type="submit"
                                                                                        variant="outlined"
                                                                                        sx={{ borderRadius: '100px !important' }}
                                                                                        onClick={() => {
                                                                                            const urls = chat.msg?.data?.bdd_response?.download_urls;
                                                                                            if (urls?.feature) {
                                                                                                handleBDDDownload(urls.feature, Selectedvalue == 'storyId' ? chat.fileName + userInput + '_Feature' : '' + chat.fileName + '_Feature')
                                                                                            }
                                                                                            if (urls?.iqe) {
                                                                                                handleBDDDownload(urls.iqe, Selectedvalue == 'storyId' ? userInput + '_Json' : '' + 'Json')
                                                                                            }
                                                                                            handleBDDDownload(chat.msg?.data?.test_case_generation_excel_download_url, Selectedvalue == 'storyId' ? chat.fileName + userInput + '_Test_Case' : '' + chat.fileName + 'Test_Case')
                                                                                        }}
                                                                                    >
                                                                                        Download
                                                                                    </Button>
                                                                                    <br />
                                                                                    <div className='mt-3'>
                                                                                        <RouteToIQE /> </div>
                                                                                </div>
                                                                            </>
                                                                            {chat.msg?.data?.bdd_response && !chat.msg?.data?.bdd_response.success && (
                                                                                <div className='hardStopError d-flex align-items-center justify-content-between'>
                                                                                    <div className=''>
                                                                                        BDD Generation failed. Please try again.
                                                                                    </div>
                                                                                    <Button
                                                                                        className='me-4'
                                                                                        variant="contained"
                                                                                        sx={{ borderRadius: '100px !important' }}
                                                                                        onClick={retryLastBDDCreation}
                                                                                    >
                                                                                        Retry
                                                                                    </Button>
                                                                                </div>
                                                                            )}
                                                                        </>
                                                                    )}


                                                                </>
                                                            }

                                                            {chat.step == 'step7' &&
                                                                <div>
                                                                    <div className='intermediate-msgs  p-2 mb-1 intermediate-msg" '>
                                                                        Please upload required screenshots to proceed generating BDD.
                                                                    </div>
                                                                    <Button
                                                                        className='me-4'
                                                                        variant="contained"
                                                                        sx={{ borderRadius: '100px !important' }}
                                                                        onClick={handleScreenshotUpload}
                                                                    >
                                                                        Upload & Proceed
                                                                    </Button>
                                                                    <input
                                                                        type="file"
                                                                        multiple
                                                                        accept="image/png, image/jpeg"
                                                                        ref={fileInputRef4}
                                                                        style={{ display: 'none' }}
                                                                        onChange={(e) => uploadBDDAttachment(e.target.files)}
                                                                    />
                                                                </div>
                                                            }
                                                            {chat.step == 'error' &&
                                                                <div className='hardStopError'>
                                                                    {chat.msg}
                                                                </div>
                                                            }
                                                        </div>
                                                    )}


                                                </div>
                                            </div>
                                        )}

                                    </div>
                                    {loadingIntermediate && (
                                        <div className='intermediate-msgs receiver p-2 mb-3 intermediate-msg'>
                                            <div className='mt-1'>
                                                <div>
                                                    {Array.isArray(loadingMsgList) && loadingMsgList.length > 0 ? (
                                                        loadingMsgList.map((msg, index) => (
                                                            <div key={index}>
                                                                {msg}
                                                                {index === loadingMsgList.length - 1 && (
                                                                    <AnimatedDots interval={500} />
                                                                )}
                                                                <div ref={bottomSentinelRef} />
                                                            </div>
                                                        ))
                                                    ) : (
                                                        <div>
                                                            {loadingMsg
                                                                ? loadingMsg == "Generating test ideas based on the defined acceptance criteria and mapping associated functions to assess potential risks and impacts"
                                                                    ?
                                                                    <div className='intermediate-msgs  p-2 mb-1 intermediate-msg" ' style={{ paddingBottom: '0' }}>

                                                                        <p style={{ marginBottom: '0', paddingBottom: '0' }}>
                                                                            Generating test ideas based on the defined acceptance criteria
                                                                        </p>
                                                                        <p style={{ marginBottom: '0', paddingBottom: '0' }}>
                                                                            Mapping associated functions to assess potential risks and impacts
                                                                            <AnimatedDots interval={500} />
                                                                        </p>
                                                                        <div ref={bottomSentinelRef} />
                                                                    </div>


                                                                    : loadingMsg
                                                                : 'Analyzing user story and preparing quality enhancements'}{" "}
                                                            {loadingMsg !== "Generating test ideas based on the defined acceptance criteria and mapping associated functions to assess potential risks and impacts" && <AnimatedDots interval={500} />}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                    {endpointError && !hardStop && (
                                        <div className='hardStopError d-flex align-items-center justify-content-between'>
                                            Something went wrong. Please try again.
                                            {BDDError && (
                                                <Button
                                                    className='me-4'
                                                    variant="contained"
                                                    sx={{ borderRadius: '100px !important' }}
                                                    onClick={retryLastBDDCreation}
                                                >
                                                    Retry
                                                </Button>
                                            )}

                                        </div>
                                    )}
                                    {hardStop && (
                                        <div className='hardStopError d-flex align-items-center justify-content-between'>
                                            Your request could not be processed at this time due to a temporary service interruption. Please try again later.
                                        </div>
                                    )}

                                </div>

                            )}

                        <div ref={bottomRef} />
                    </div>
                </div>

                <div className='chat-box-impact-analyzer' ref={barRef} style={{ maxWidth: 'none', bottom: '0' }}>
                    <div style={{ maxWidth: '900px', margin: '0 auto' }}>
                        <div className='pt-2 pb-4 bg-white'>





                            {collapsed ? (
                                <Box
                                    sx={{
                                        border: '1px solid #ccc',
                                        borderRadius: '8px',
                                        backgroundColor: '#fff',
                                        width: 36,
                                        height: 36,
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        cursor: 'pointer',
                                        // optional: fixed size even in responsive layouts
                                    }}
                                >
                                    <Tooltip title="Expand" arrow>
                                        <IconButton
                                            size="small"
                                            onClick={() => setCollapsed(false)}
                                            aria-label="Expand"
                                        >
                                            <OpenInFullIcon fontSize="small" />
                                        </IconButton>
                                    </Tooltip>
                                </Box>
                            ) : (




                                <Collapse in timeout={250}>
                                    <div className='gradientBorder'>
                                        <Box
                                            sx={{
                                                border: '1px solid #ccc',
                                                borderRadius: '20px',
                                                width: '100%',
                                                backgroundColor: '#fff',
                                                padding: '10px'
                                            }}
                                        >
                                            <div>
                                                <div className='d-flex' style={{ gap: '10px' }}>
                                                    {uploadedFile.length > 0 && uploadedFile.map((file, index) => (
                                                        <Tooltip title={file.name} arrow placement="top"
                                                            componentsProps={{
                                                                tooltip: {
                                                                    sx: {
                                                                        fontSize: '10px',
                                                                    },
                                                                },
                                                            }}>
                                                            <Box
                                                                key={index}
                                                                sx={{
                                                                    padding: '10px',
                                                                    border: '1px solid #ccc',
                                                                    borderRadius: '8px',
                                                                    marginBottom: '10px',
                                                                    display: 'flex',
                                                                    alignItems: 'center',
                                                                    gap: '10px',
                                                                    backgroundColor: '#f9f9f9',
                                                                    width: '150px',
                                                                    overflow: 'hidden',
                                                                    textOverflow: 'ellipsis',
                                                                    whiteSpace: 'nowrap',
                                                                }}
                                                            >
                                                                <InsertDriveFileIcon />
                                                                <div
                                                                    style={{
                                                                        flex: 1,
                                                                        overflow: 'hidden',
                                                                        textOverflow: 'ellipsis',
                                                                        whiteSpace: 'nowrap',
                                                                    }}
                                                                >
                                                                    {file.name}
                                                                </div>
                                                                <CloseIcon
                                                                    className='cursor-pointer'
                                                                    fontSize="small"
                                                                    onClick={() => handleRemoveFile(index)}
                                                                />
                                                            </Box>
                                                        </Tooltip>
                                                    ))}
                                                </div>
                                                {Selectedvalue ?
                                                    (

                                                        <Box>
                                                            <div className='inputList d-flex align-items-center'>
                                                                <img className='me-2 cursor-pointer' width='20' src={backCurve} onClick={clearSelection} />
                                                                <b className='me-3'>{Selectedvalue == 'storyId' ? 'Story ID' : 'Story Text'}</b>
                                                            </div>
                                                        </Box>
                                                    ) : (
                                                        <Box>
                                                            <div className='inputList d-flex align-items-center'>
                                                                <b className='me-3'> Select input type:</b>
                                                                <div className='d-flex align-items-center gap-3'>
                                                                    <div className='inputtypes' onClick={() => handleChange('storyId')}>Story ID</div>
                                                                    <div className='inputtypes' onClick={() => handleChange('storyText')}>Story Text</div>
                                                                </div>
                                                            </div>
                                                        </Box>
                                                    )}
                                                <Box>
                                                    <TextField
                                                        variant="standard"
                                                        placeholder={placeholderText}
                                                        fullWidth
                                                        multiline
                                                        maxRows={4}
                                                        value={inputVal}
                                                        onChange={(e) => { setInputVal(e.target.value); }}
                                                        onKeyDown={handleKeyDown}
                                                        InputProps={{
                                                            disableUnderline: true,
                                                        }}
                                                        disabled={Selectedvalue == ''}
                                                        sx={{ marginBottom: '15px', marginTop: '5px' }}
                                                    />
                                                </Box>
                                                <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                                                    <div className='d-flex gap-2 align-items-center'>
                                                        <img className='toolsIcon cursor-pointer me-2' src={add} onClick={handleFileClick} />
                                                        <img className='toolsIcon cursor-pointer me-2' src={tools} /> Tools

                                                        <input
                                                            type="file"
                                                            multiple
                                                            ref={fileInputRef}
                                                            style={{ display: 'none' }}
                                                            accept="image/png, image/jpeg,
                                                        application/msword,
                                                        application/vnd.openxmlformats-officedocument.wordprocessingml.document,
                                                        .doc,
                                                        .docx"
                                                            onChange={handleFileChange}
                                                        />

                                                    </div>
                                                    <div className='d-flex gap-2 align-items-center'>
                                                        <Tooltip title="Collapse" arrow>
                                                            <IconButton
                                                                size="small"
                                                                onClick={() => setCollapsed(true)}
                                                                aria-label="Expand"
                                                            >
                                                                <CloseFullscreenIcon fontSize='medium' />
                                                            </IconButton>
                                                        </Tooltip>
                                                        <img className='toolsIcon cursor-pointer me-2' src={pencil} />
                                                        {msgLoading
                                                            ? <StopCircleIcon className='cursor-pointer' sx={{ fontSize: 24 }} onClick={() => { abortControllerRef.current?.abort(); setHardStop(true); setMsgLoading(false) }} />
                                                            : <img className='toolsIcon cursor-pointer' src={send} onClick={() => { if (Selectedvalue) { submitValue(); } }} />}
                                                    </div>
                                                </Box>
                                            </div>
                                        </Box>
                                    </div>
                                </Collapse>
                            )}

                        </div>
                    </div>
                </div>
            </div >

            <ConfirmationModal
                open={openConfirmationModal}
                onConfirm={BDDConfirmation}
                message={`Your scenarios are ready.<br/>Shall we move ahead and generate BDD?`}
                title={'Automation First'}
                successButton={'Generate BDD'}
                closeButton={'Later'}
                moveBack={() => {
                    undoProceed()
                    setGenerateBDD(false);
                    setConfirmationModal(false);
                    setOpenBDD(false);
                }}
            />

            <GenerateBDD
                open={openBDD}
                onConfirm={generate}
                onClose={skipBDD}
                moveBack={() => {
                    undoProceed()
                    setGenerateBDD(false);
                    setConfirmationModal(false);
                    setOpenBDD(false);
                }}
            />
        </>

    )

}


