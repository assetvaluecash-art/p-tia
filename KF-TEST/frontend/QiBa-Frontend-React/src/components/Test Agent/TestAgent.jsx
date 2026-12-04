import React, { useEffect, useState, useRef } from 'react';

import EditableCards from './EditableCards';
import '../../css/chat.css';
import '../../css/TestAgent.css';
import { useDispatch, useSelector } from 'react-redux';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeSanitize from 'rehype-sanitize';
import { TextField, Box, Button } from '@mui/material';
import add from '../../assets/add.svg';
import pencil from '../../assets/pencil.svg';
import send from '../../assets/arrow-up-gradient.svg';
import tools from '../../assets/tools.svg';
import back from '../../assets/back.svg';
import download from '../../assets/download.svg';
import upload from '../../assets/upload.svg';
import copy from '../../assets/copy-story-id.svg';
import id from '../../assets/images/agentId.png';
import StopCircleIcon from '@mui/icons-material/StopCircle';
import InsertDriveFileIcon from '@mui/icons-material/InsertDriveFile';
import CloseIcon from '@mui/icons-material/Close';

import { ReactSVG } from 'react-svg';

import { fetchAgent, agentChat, agentCall, streamAgentChat } from './TestAgentService';
import { fetchDropDownValues, setShowChat, setRefreshCalled, setData, setSelectedTestAgentDetails, setShowButtons, jiraStatusUpdateFun, setJiraStatusUpdate } from './testAgentSlice';

import ButtonList from './ButtonList';
import AnimatedDots from './AnimatedDots'
import DataDisplay from './DataDisplay';
import ImpactAnalyserAgent from './ImpactAnalyserAgent/ImpactAnalyserAgent';
import ImpactAnalyserAgentV2 from './ImpactAnalyserAgentV2/ImpactAnalyserAgent';
import TCGenerationAgentV2 from './TCGenerationAgentV2/TCGenerationAgentV2';
import IndividualAgent from './Individual Agent/IndividualAgent';
import Tooltip from '@mui/material/Tooltip';
import { Typography } from '@mui/material';
import DefectLeakageAnalysisAgent from './Agents/Defect Leakage Analysis Agent/DefectLeakageAnalysisAgent';
import LandingPage from './LandingPage/LandingPage';



import uus from './../../assets/scoringagent/uus.svg'
import cr from './../../assets/scoringagent/cr.svg'
import dft from './../../assets/scoringagent/dft.svg'
import ie from './../../assets/scoringagent/ie.svg'
import iso from './../../assets/scoringagent/iso.svg'
import msg from './../../assets/scoringagent/msg.svg'
import rfe from './../../assets/scoringagent/rfe.svg'
import soda from './../../assets/scoringagent/soda.svg'
import su from './../../assets/scoringagent/su.svg'





const landingPageSteps = [
    {
        id: "1",
        title: "Upload User Story",
        functionality: "Accept the story in a normalized template and trigger evaluation.",
        underTheHood: "FastAPI ingestion → schema validation → preprocessing & normalization.",
        icon: uus,
    },
    {
        id: "2",
        title: "Story Understanding",
        functionality: "Read the story text and extract quality cues required for deterministic INVEST and ISO scoring.",
        underTheHood: "Domain-aware embeddings(FinBERT)→ semantic cue detection→ ambiguity,dependency & clarity markers.",
        icon: su,
    },
    {
        id: "3",
        title: "Domain & Function Tagging",
        functionality: "Add Domain and functional tags (module → function → sub-function) to the story.",
        underTheHood: "Glossary rule-matching → embedding similiarity → hierarchical disambiguation → structured tagging JSON.",
        icon: dft,
    },
    {
        id: "4",
        title: "Context Retrieval (Weaviate)",
        functionality: "Retrieve domain-relevant context such as glossary terms, dependency relationships, and functional linkages to strengthen tagging and scoring.",
        underTheHood: "Weaviate vector search → BM25 lookup → domain filters → retrieval of dependency mappings (module/function/sub-function relationships)",
        icon: cr,
    },
    {
        id: "5",
        title: "INVEST Evaluation (Agile Mode)",
        functionality: "Evaluate the story against INVEST principles to detect gaps in structure, independence, value, estimability , size, and testability",
        underTheHood: "Deterministic rule engine → literal + semantic cue matching → priciple level verdicts → overall INVEST verdict",
        icon: ie,
    },
    {
        id: "6",
        title: "ISO/ISTQB Evaluation (Agile + Waterfall)",
        functionality: "Assess requirement quality across clarity, completeness, feasibility, consistency, traceability, testability, validation & correctness",
        underTheHood: "ISO rule engine → cue based level scoring (1-5) → hard-stop rules → weighted normalization → final ISO maturity score",
        icon: iso,
    },
    {
        id: "7",
        title: "Maturity Score Generation",
        functionality: "Combine INVEST and ISO results into a unified readiness score for QE gating and story quality assessment.",
        underTheHood: "Weighted scoring model → rule-based caps (e.g., low testability reduces overall) → readiness classification.",
        icon: msg,
    },
    {
        id: "8",
        title: "Recommendations for Enhancements",
        functionality: "Provide targeted improvements to strengthen clarity, completeness, testability, and acceptance criteria.",
        underTheHood: "Heuristic suggestion library → controlled templates → domain-aware refinement rules.",
        icon: rfe,
    },
    {
        id: "9",
        title: "Structured Output for Downstream Agents",
        functionality: "Publish enriched and scored story JSON for Scenario Generator, Impact Analyzer, Risk Engine, and other QE automation agents.",
        underTheHood: "JSON assembly → schema compliance → tagging metadata → trace logs for auditability.",
        icon: soda,
    },
];
const intermediateTexts = {
    0: [],
    "Scoring Agent": ['Validating story against INVEST', 'Running ISO/IEC quality checks', 'Applying ISTQB maturity rules', 'Aggregating overall maturity score'],
    "Enhancement/Uplift Agent": ['Reviewing gaps & recommendations', 'Improving the user story', 'Adding regulatory & NFR details', 'Finalizing uplifted user story draft'],
    "Test Case Generation Agent": ['Parsing acceptance criteria', 'Ingesting screenshots/Figma design', 'Referencing past similar test cases', 'Generating high-value test scenarios'],
    "BDD Generation Agent": ['Mapping test cases to Gherkin format', 'Building feature files', 'Checking step definition coverage', 'Preparing executable BDD scripts'],
    "Execution Engine": ['Spinning up execution environment', 'Executing feature file batch', 'Collecting logs & screenshots', 'Compiling execution summary', 'Execution run completed. Preparing defect list'],

    "Defect Triage Summary Agent": ['Reviewing all outstanding defects', 'Correlating test failures with business impact', 'Recommending fix vs defer for each defect', 'Updating JIRA with triage recommendation and rationale'],
    "Defect Leakage Agent": ['Scanning defect logs', 'Mapping leaked defects to test coverage gaps', 'Summarizing leakage patterns', 'Highlighting improvement areas'],
    "Impact Analyzer Agent": ['Analyzing user story', 'Aligning to domain ontology', 'Lexical standardisation',],

}

const ButtonLableId = {
    'Enhance User Story': "Enhancement/Uplift Agent",
    'Generate Test Case': "Test Case Generation Agent",
    'Log Requirement Defect': "Defect Leakage Agent",
    'Generate Test Cases': "Test Case Generation Agent",
    'Generate BDD': "BDD Generation Agent",
    'Execution': "Execution Engine"
}

const labelMap = {
    NO_ACCEPTANCE_CRITERIA: "Missing Acceptance Criteria",
    MISSING_BUSINESS_VALUE: "Missing Business Value",
    DUPLICATE_STORY_ID: "Duplicated issueKey"
};

export default function TestAgent() {
    const [cards, setCards] = useState(null);
    const [filteredCard, setFilteredCards] = useState(null);
    // const [showChat, setShowChat] = useState(false)
    const [selectedAgent, setSelectedAgent] = useState({});
    const [prompt, setPrompt] = useState('');
    const hasFetched = useRef(false);
    const [chats, setChats] = useState([]);

    const [intermediateIndex, setIntermediateIndex] = useState(0);
    const [loadingIntermediate, setLoadingIntermediate] = useState(false);
    const [intermediateMsgs, setIntermediateMsgs] = useState([]);
    const intervalRef = useRef(null);
    const [promptValue, setPromptValue] = useState('')
    const [shouldSubmit, setShouldSubmit] = useState(false);
    const [agentResponse, setAgentResponse] = useState({ agent1: null, agent2: null, agent3: null, agent4: null })
    const BASE_URL = import.meta.env.VITE_AGENT_STREAM_API_URL;
    const BASE_NEW_URL = import.meta.env.VITE_AGENT_STREAM_API_URL;
    const V2_BASE_URL = import.meta.env.VITE_AGENT_V2_API_URL;
    const BASE_STREAM_URL_V2 = import.meta.env.VITE_STREAM_V2_API_BASE_URL;


    const { data, searchTerm, filterChip, filterDetails, filterDetailsOptions, refreshCalled, selectedTestAgentDetails, showButtons, jiraStatusUpdate } = useSelector((state) => state.testAgent);

    const [screenshotFiles, setScreenshotFiles] = useState([]);
    const fileInputRef = useRef(null);
    const [fileUploadError, setFileUploadError] = useState(false);


    useEffect(() => {
        let obj = {
            'id': '',
            'sentByMe': false,
            'msg': jiraStatusUpdate,
            'showLable': false,
            'agent': 'nonAgent'
        }

        jiraStatusUpdate.length > 0 && setChats(prev => [...prev, obj]);
    }, [jiraStatusUpdate])

    const dispatch = useDispatch();
    const { showChat } = useSelector((state) => state.testAgent);
    const bottomRef = useRef(null);
    const [loading, setLoading] = useState(false);
    const abortControllerRef = useRef(new AbortController());

    useEffect(() => {
        dispatch(fetchDropDownValues("TestingPhase"));
        dispatch(fetchDropDownValues("Persona"));

    }, [dispatch]);
    useEffect(() => {
        if (bottomRef.current) {
            bottomRef.current.scrollIntoView({ behavior: 'smooth' });
        }
    }, [chats]);
    useEffect(() => {
        if (Array.isArray(cards) && cards.length > 0) {

            const filtered = cards.filter(prompt => {


                const matchesSearch = prompt['title'].toLowerCase().includes(searchTerm);


                const matchesPersona =
                    filterChip.toLowerCase() === 'all' ||

                    (prompt['persona'] &&
                        prompt['persona'].toLowerCase().includes(filterChip.toLowerCase()));




                const isEqualTestingPhase = (filterDetails.testingPhase.length === filterDetailsOptions.testingPhaseOptions.length &&
                    filterDetails.testingPhase.every(item => filterDetailsOptions.testingPhaseOptions.includes(item))) || filterDetails.testingPhase.length == 0;

                const matchesTestingPhase = isEqualTestingPhase ||
                    filterDetails.testingPhase.some(
                        phase => prompt['testingPhase']?.toLowerCase().includes(phase.toLowerCase())
                    );






                return (
                    matchesSearch
                    &&
                    matchesPersona &&
                    matchesTestingPhase

                );
            });
            setFilteredCards(filtered);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [cards, searchTerm, filterChip, filterDetails]);

    useEffect(() => {
        return () => {
            clearInterval(intervalRef.current);
            dispatch(setShowChat(false))
            setSelectedAgent({})
            dispatch(setSelectedTestAgentDetails({}));
        };
    }, []);

    useEffect(() => console.log(selectedTestAgentDetails), [selectedTestAgentDetails])



    useEffect(() => {
        if (!hasFetched.current) {
            hasFetched.current = true;
            fetchAllAgent();

        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    useEffect(() => {
        if (refreshCalled) {

            fetchAllAgent();
            dispatch(setRefreshCalled(false))
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [refreshCalled])

    useEffect(() => {
        if (shouldSubmit) {
            submitPrompt(promptValue);
            setShouldSubmit(false);
        }
    }, [selectedTestAgentDetails, shouldSubmit])

    const fetchAllAgent = async () => {
        fetchAgent()
            .then((data) => {
                setCards(data)
                dispatch(setData(data))
            }
            )
            .catch((err) => {
                console.error('Error fetching users:', err);
            });
    };

    const handleCardClick = (value) => {
        dispatch(setSelectedTestAgentDetails(value))

        setSelectedAgent(value)
        // setShowChat(true)
        dispatch(setShowChat(true))
    }

    const backToHome = () => {
        // setShowChat(false)
        dispatch(setShowButtons(false))
        dispatch(setShowChat(false))
        setAgentResponse({ agent1: null, agent2: null, agent3: null, agent4: null })
        setChats([])
        setJiraStatusUpdate('')
    }

    function submitPrompt(value) {
        if (value && value.trim() != '' && !loading) {
            setLoading(true)
            if (value.startsWith("@")) {
                value = value.slice(1);
                dispatch(setShowButtons(false))
                let obj = {
                    id: '',
                    sentByMe: true,
                    msg: value.trim(),
                    rawMsg: prompt,
                    file: screenshotFiles && screenshotFiles.length > 0
                        ? screenshotFiles.map(file => ({
                            name: file.name,
                            url: URL.createObjectURL(file),
                            type: file.type
                        }))
                        : [],
                    showLable: false,
                };
                setChats(prev => [...prev, obj]);
                setPrompt('');
                const agentId = selectedTestAgentDetails.title || selectedTestAgentDetails.agent_id;
                const intermediate = intermediateTexts[agentId] || [];
                setIntermediateMsgs(intermediate);
                setIntermediateIndex(0);
                setLoadingIntermediate(true);
                intervalRef.current = setInterval(() => {
                    setIntermediateIndex(prev => {
                        if (prev + 1 < intermediate.length) {
                            return prev + 1;
                        } else {
                            clearInterval(intervalRef.current);
                            return prev;
                        }
                    });
                }, 10000);

                if (selectedTestAgentDetails.title == "Scoring Agent") {
                    agentChat(value)
                        .then((res) => {
                            let obj2 = {
                                'id': '',
                                'sentByMe': false,
                                'msg': { ...res.stage1_result, ...res.stage2_result },
                                'showLable': false,
                                'agent': 'agent1'
                            }
                            setLoadingIntermediate(false);
                            setIntermediateIndex(0);
                            setIntermediateMsgs([]);
                            clearInterval(intervalRef.current);

                            (!res.stage1_result?.hard_stops_detected || res.stage1_result.hard_stops_detected.length === 0) && dispatch(setShowButtons(true));

                            setAgentResponse({ ...agentResponse, agent1: { ...res.stage1_result, ...res.stage2_result, combined_path: res?.combined_path, title: res?.data?.title, desc: res?.data?.description } })
                            setChats(prev => [...prev, obj2]);
                            setLoading(false)
                        })
                        .catch((err) => {
                            const isServerDown = err.message.includes('Failed to fetch') || err.message.includes('NetworkError');
                            let obj2 = {
                                'id': '',
                                'sentByMe': false,
                                'msg': isServerDown ? 'An unexpected error occurred.' : ' This story is not found in the backlog.',
                                'showLable': false,
                                'agent': isServerDown ? 'serverDown' : 'noData'
                            }
                            setChats(prev => [...prev, obj2]);
                            setLoadingIntermediate(false);
                            setIntermediateIndex(0);
                            setIntermediateMsgs([]);
                            clearInterval(intervalRef.current);
                            setLoading(false)
                            console.error(err);
                        });

                }
                if (selectedTestAgentDetails.title == "Enhancement/Uplift Agent") {
                    let url = `${BASE_URL}/agents/langgraph/run`
                    const payload = {
                        issue: value,
                        qe_result_json_path: agentResponse?.agent1?.combined_path || '',
                        // qe_result_json_path: "/home/QiBa/Agents/Qiba-Agents/output/qe_combined_SPECT-389.json"
                    };
                    agentCall(url, JSON.stringify(payload)).then((res) => {
                        let chatAfterRes = {
                            'id': '',
                            'sentByMe': false,
                            'msg': { ...res.data },
                            'showLable': false,
                            'agent': 'agent2'
                        }
                        setLoadingIntermediate(false);
                        setIntermediateIndex(0);
                        setIntermediateMsgs([]);
                        clearInterval(intervalRef.current);
                        dispatch(setShowButtons(true))
                        setChats(prev => [...prev, chatAfterRes]);
                        setAgentResponse({ ...agentResponse, agent2: { ...res } })
                        setLoading(false)
                    })
                        .catch((err) => {
                            const isServerDown = err.message.includes('Failed to fetch') || err.message.includes('NetworkError');
                            let obj2 = {
                                'id': '',
                                'sentByMe': false,
                                'msg': isServerDown ? 'An unexpected error occurred.' : ' This story is not found in the backlog.',
                                'showLable': false,
                                'agent': isServerDown ? 'serverDown' : 'noData'
                            }
                            setChats(prev => [...prev, obj2]);
                            setLoadingIntermediate(false);
                            setIntermediateIndex(0);
                            setIntermediateMsgs([]);
                            clearInterval(intervalRef.current);
                            setLoading(false)
                            console.error('Error fetching users:', err);
                        });
                }
                if (selectedTestAgentDetails.title == "Test Case Generation Agent") {
                    // const url = `${BASE_URL}/testcases/generate/from-uplift-path`;
                    // const payload = {
                    //     "uplift_json_path": agentResponse?.agent2?.data?.files_out?.json || '',
                    //     "output_format": "excel"
                    // };
                    if (screenshotFiles.length != 0) {
                        setFileUploadError(false)
                        const url = `${BASE_URL}/testcases/generate/v3`;
                        const formData = new FormData();
                        formData.append('uplift_json_path', agentResponse?.agent2?.data?.files_out?.json || '');
                        screenshotFiles.forEach((file) => {
                            formData.append('screenshot_files', file); // same key for each file
                        });
                        formData.append('output_format', 'excel');
                        formData.append('use_vision_ocr', 'true');
                        setScreenshotFiles([]);

                        agentCall(url, formData).then((res) => {
                            let chatAfterRes = {
                                'id': '',
                                'sentByMe': false,
                                'msg': { ...res },
                                'showLable': false,
                                'agent': 'agent3'
                            }

                            setLoadingIntermediate(false);
                            setIntermediateIndex(0);
                            setIntermediateMsgs([]);
                            clearInterval(intervalRef.current);
                            dispatch(setShowButtons(true))
                            setChats(prev => [...prev, chatAfterRes]);
                            setAgentResponse({ ...agentResponse, agent3: { ...res } })
                            setLoading(false)
                        })
                            .catch((err) => {
                                const isServerDown = err.message.includes('Failed to fetch') || err.message.includes('NetworkError');
                                let obj2 = {
                                    'id': '',
                                    'sentByMe': false,
                                    'msg': isServerDown ? 'An unexpected error occurred.' : ' This story is not found in the backlog.',
                                    'showLable': false,
                                    'agent': isServerDown ? 'serverDown' : 'noData'
                                }
                                setChats(prev => [...prev, obj2]);
                                setScreenshotFiles([]);
                                setLoadingIntermediate(false);
                                setIntermediateIndex(0);
                                setIntermediateMsgs([]);
                                setFileUploadError(false)
                                clearInterval(intervalRef.current);
                                setLoading(false)
                                console.error('Error fetching users:', err);
                            });
                    } else {
                        setFileUploadError(true)
                        setLoadingIntermediate(false);
                        setIntermediateIndex(0);
                        setIntermediateMsgs([]);
                        clearInterval(intervalRef.current);
                        dispatch(setShowButtons(true))
                    }
                }

                // generate BDD
                if (selectedTestAgentDetails.title == "BDD Generation Agent") {
                    const url = `${BASE_URL}/bdd/generate`;
                    let body = {
                        "story_json": {
                            "uplifted": agentResponse?.agent2?.data?.uplift?.uplifted,
                            "jiraIssueKey": agentResponse?.agent2?.data?.uplift?.jiraIssueKey
                        },
                        "testcases_json": agentResponse?.agent3?.data?.test_cases,
                        "ux_context_json": {
                            "ux_context": agentResponse?.agent3?.ux_context_debug['ux_context_debug.json']?.ux_context,
                        },
                        "model": "gemma3:12b",
                        "base_url": "http://35.208.75.54:11434/",
                        "temperature": 0.0
                    }
                    agentCall(url, JSON.stringify(body)).then((res) => {
                        let chatAfterRes = {
                            'id': '',
                            'sentByMe': false,
                            'msg': { ...res },
                            'showLable': false,
                            'agent': 'agent4'
                        }
                        setScreenshotFiles([]);
                        setLoadingIntermediate(false);
                        setIntermediateIndex(0);
                        setIntermediateMsgs([]);
                        clearInterval(intervalRef.current);
                        dispatch(setShowButtons(true))
                        setChats(prev => [...prev, chatAfterRes]);
                        setAgentResponse({ ...agentResponse, agent4: { ...res } })
                        setLoading(false)
                    })
                        .catch((err) => {
                            const isServerDown = err.message.includes('Failed to fetch') || err.message.includes('NetworkError');
                            let obj2 = {
                                'id': '',
                                'sentByMe': false,
                                'msg': isServerDown ? 'An unexpected error occurred.' : ' This story is not found in the backlog.',
                                'showLable': false,
                                'agent': isServerDown ? 'serverDown' : 'noData'
                            }
                            setChats(prev => [...prev, obj2]);
                            setScreenshotFiles([]);
                            setLoadingIntermediate(false);
                            setIntermediateIndex(0);
                            setIntermediateMsgs([]);
                            clearInterval(intervalRef.current);
                            setLoading(false)
                            console.error('Error fetching users:', err);
                        });
                }


                // use it for event streaming response

                // const formData = new FormData();
                // formData.append('prompt', obj1.issue_key);
                // let accumulatedMessage = '';
                // agentChat({
                //     url: 'http://192.168.68.17:8000/rag/chat-stream',
                //     payload: formData,
                // onMessage: (chunk) => {
                //     accumulatedMessage += chunk;
                //     setChats(prev => {
                //     const updated = [...prev];
                //     const last = updated[updated.length - 1];

                //     if (last && !last.sentByMe) {
                //         updated[updated.length - 1] = {
                //         ...last,
                //         msg: accumulatedMessage,
                //         generateResponse: false
                //         };
                //     } else {
                //         updated.push({
                //         id: '',
                //         sentByMe: false,
                //         msg: chunk,
                //         showLable: false,
                //         generateResponse: true,
                //         reaction_score: 0
                //         });
                //     }

                //     return updated;
                //     });
                // },
                // onError: (err) => {
                //     console.error('Stream error:', err);
                // }
                // }).then(() => {
                // dispatch(setShowButtons(true));

                // setChats(prev => {
                //     const updated = [...prev];
                //     const last = updated[updated.length - 1];
                //     updated[updated.length - 1] = {
                //     ...last,
                //     msg: accumulatedMessage,
                //     showLable: true
                //     };
                //     return updated;
                // });
                // }).catch(err => {
                // console.error('Fetch failed:', err);
                // });
            } else {
                chatStream(value)
            }
        }

    }

    function chatStream(value) {
        let obj = {
            id: '',
            sentByMe: true,
            msg: value.trim(),
            rawMsg: prompt,
            showLable: false,
        };
        setChats(prev => [...prev, obj]);
        setPrompt('');
        // use it for event streaming response

        const formData = new FormData();
        formData.append('prompt', obj.msg);
        let accumulatedMessage = '';
        streamAgentChat({
            url: `${BASE_STREAM_URL_V2}/knowledge/live-response-stream`,
            payload: formData,
            signal: abortControllerRef.current.signal,
            onChunk: (chunk) => {
                accumulatedMessage += chunk;
                setChats(prev => {
                    const updated = [...prev];
                    const last = updated[updated.length - 1];

                    if (last && !last.sentByMe) {
                        updated[updated.length - 1] = {
                            ...last,
                            msg: accumulatedMessage,
                        };
                    } else {
                        updated.push({
                            id: '',
                            sentByMe: false,
                            msg: chunk,
                            showLable: false,
                            chatStream: true
                        });
                    }

                    return updated;
                });
            },
            onError: (err) => {
                console.error('Stream error:', err);
            }
        }).then(() => {
            // dispatch(setShowButtons(true));

            setChats(prev => {
                const updated = [...prev];
                const last = updated[updated.length - 1];
                updated[updated.length - 1] = {
                    ...last,
                    msg: accumulatedMessage,
                    showLable: true
                };
                setLoading(false);
                return updated;
            });
        }).catch(err => {
            console.error('Fetch failed:', err);
        });


    }

    const dynamicButtonClick = (id, name) => {
        if (name === 'Update JIRA') {
            const uplifted = agentResponse.agent2?.data?.uplift?.uplifted;

            const payload = {
                key: agentResponse.agent2?.data?.uplift?.jiraIssueKey,
                title: uplifted?.title,
                description: uplifted?.description,
                acceptance_criteria: uplifted?.acceptanceCriteria,
                dod: Array.isArray(uplifted?.dod) ? uplifted.dod.join(', ') : uplifted?.dod,
                dor: Array.isArray(uplifted?.dor) ? uplifted.dor.join(', ') : uplifted?.dor,
                testScenarios: Array.isArray(uplifted?.testScenarios) ? uplifted.testScenarios.join(', ') : uplifted?.testScenarios,
                nfrs: uplifted?.nfrs,
                businessValue: agentResponse.agent2?.data?.uplift?.uplifted?.businessValue
            };

            dispatch(jiraStatusUpdateFun(payload));
        } else {
            const idValue = ButtonLableId[name] || 0;
            const value = idValue !== 0 ? data.find(details => details.title === idValue) || {} : {};

            if (value && Object.keys(value).length > 0) {
                if (selectedTestAgentDetails.title === "Scoring Agent") {
                    if (name === 'Generate Test Case') {
                        if (screenshotFiles.length !== 0) {
                            dispatch(setSelectedTestAgentDetails(value));
                            setShouldSubmit(true);
                            setFileUploadError(false);
                            dispatch(setShowButtons(false));
                        } else {
                            setFileUploadError(true);
                            setShouldSubmit(false);
                            dispatch(setShowButtons(true));
                        }
                    } else {
                        dispatch(setSelectedTestAgentDetails(value));
                        setShouldSubmit(true);
                        setFileUploadError(false);
                        dispatch(setShowButtons(false));
                    }
                } else if (selectedTestAgentDetails.title !== "Enhancement/Uplift Agent" || screenshotFiles.length !== 0) {
                    dispatch(setSelectedTestAgentDetails(value));
                    setShouldSubmit(true);
                    dispatch(setShowButtons(false));
                } else if (selectedTestAgentDetails.title === "Enhancement/Uplift Agent" && screenshotFiles.length === 0) {
                    setFileUploadError(true);
                    setShouldSubmit(false);
                    dispatch(setShowButtons(true));
                }
            }
        }
    };



    const submit = (e) => {
        // const height = inputRef.current.offsetHeight;
        // setInputHeight(height + 50);
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            submitPrompt(e.target.value);
        }

    };

    const handlePaste = async () => {
        try {
            const text = await navigator.clipboard.readText();
            setPrompt(text)
        } catch (err) {
            console.error('Failed to read clipboard contents: ', err);
        }
    };


    const handleDownload = (file) => {
        const link = document.createElement('a');
        link.href = BASE_URL + file;
        link.download = 'test_cases.xlsx';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    const cancelChatStream = () => {
        if (abortControllerRef.current && !promptValue.startsWith('@')) {
            abortControllerRef.current.abort();
            abortControllerRef.current = new AbortController();
            setLoading(false);
        }
    };

    const handleFileClick = () => {
        fileInputRef.current.click();
    };

    const handleFileChange = (e) => {
        const files = Array.from(e.target.files);
        if (files.length > 0) {
            setScreenshotFiles(prevFiles => {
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
        setScreenshotFiles(prev => prev.filter((_, index) => index !== indexToRemove));
    };

    const downloadFeatureFiles = async (content) => {
        try {
            const response = await fetch(BASE_URL + content, {
                method: 'GET',
                headers: {
                    Accept: 'text/plain'
                }
            });

            if (!response.ok) throw new Error('Failed to fetch feature file');

            const blob = await response.blob();
            const url = URL.createObjectURL(blob);

            const link = document.createElement('a');
            link.href = url;
            link.download = 'BDD.feature';
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);
        } catch (error) {
            console.error('Download error:', error);
        }


    };


    return (
        <>
            {selectedTestAgentDetails.title === "Impact Analyzer Agent" ? (
                <ImpactAnalyserAgent apiUrl={`${BASE_NEW_URL}/impact/enhance`} backToHome={backToHome} />
            ) : selectedTestAgentDetails.title === "Impact Analyzer Agent V2" ? (
                <ImpactAnalyserAgentV2 apiUrl={`${V2_BASE_URL}/impact/paths`} backToHome={backToHome} />
            ) : selectedTestAgentDetails.title === "Defect Leakage Analysis Agent" ? (
                <DefectLeakageAnalysisAgent backToHome={backToHome} />
            ) : selectedTestAgentDetails.title === "Test Case Generation Agent V2" ? (
                <TCGenerationAgentV2 backToHome={backToHome} />
            ) 
            : selectedTestAgentDetails.title === "Test Case Generation Agent" ? (
                <IndividualAgent backToHome={backToHome} />
            ) 
            
            : (
                (<div>
                    {!showChat ?
                        (
                            <div className='overflow-y-auto overflow-x-hidden h-100' style={{
                                overflowX: "auto",
                                "&::WebkitScrollbar?": { display: "none" },
                                msOverflowStyle: "none",
                                scrollbarWidth: "none",
                                maxHeight: '70vh'
                            }}>
                                {/* <AllPromptsSearch comp='testAgent' />
                        <div className="d-flex align-items-start">
                            <div className="flex-grow-1" style={{ flexBasis: '60%' }}>
                                <FilterChips comp='promptLibrary' />
                            </div>
                            <div style={{ flexBasis: '40%', display: 'flex', justifyContent: 'flex-end' }}>
                                <FilterDropdowns comp='promptLibrary' />
                            </div>
                        </div> */}
                                <div className='card-segment p-3' >
                                    <div className='row g-4'>
                                        {(Array.isArray(filteredCard) && filteredCard.length > 0) ? filteredCard.map((card, index) => (
                                            <div className='col-sm-12 col-md-6 col-lg-4' key={index}>
                                                <EditableCards
                                                    cardData={card}
                                                    handleCardClick={handleCardClick}
                                                />
                                            </div>
                                        )) : <Typography style={{
                                            display: 'flex',
                                            height: '70vh',
                                            justifyContent: 'center',
                                            alignItems: 'center'
                                        }}>{filteredCard === null ? 'Loading...' : 'No Results Found'}</Typography>}
                                    </div>

                                </div>
                            </div>
                        ) : (
                            <div>
                                <div className='header' style={{ margin: '-10px' }}>
                                    <div className='d-flex align-items-center'>
                                        <div className='back-outline me-3'>
                                            <ReactSVG className='header-icon cursor-pointer' src={back} onClick={() => backToHome()} />
                                        </div>
                                        <div>{selectedTestAgentDetails.title}</div>
                                    </div>
                                    {/* <div className='d-flex align-items-center'>
                                <div className='me-2'>
                                    <ReactSVG className='header-icon' src={download} />
                                </div>
                                <div>Download</div>
                            </div> */}

                                </div>

                                <div >
                                    {

                                        (chats.length == 0 && selectedTestAgentDetails.title === "Scoring Agent") ?
                                            (
                                                <div>
                                                    <LandingPage steps={landingPageSteps} headline='Requirement-to-Testability Evaluator'
                                                        desc='Deterministic + semantic scoring to assess and assure requirement testability.'></LandingPage>
                                                </div>

                                            ) :



                                            (chats.length == 0 && selectedTestAgentDetails.title !== "Scoring Agent") ?
                                                (
                                                    <div className=' chatComponent landingPage'>
                                                        <div className='banner'></div>
                                                        <div className='landingMessage title text-center mt-4'>
                                                            Hi <b>User</b>, I can help you evaluate the maturity <br />of the user story.
                                                            <div className='actions'>
                                                                <Button
                                                                    className='me-4'
                                                                    type="submit"
                                                                    variant="contained"
                                                                    onClick={handlePaste}
                                                                >
                                                                    <ReactSVG className='button me-2' src={copy} />
                                                                    Paste story ID
                                                                </Button>
                                                                <Button
                                                                    type="submit"
                                                                    variant="outlined"
                                                                >
                                                                    <ReactSVG className='button me-2' src={upload} />
                                                                    Upload Document
                                                                </Button>
                                                            </div>
                                                        </div>
                                                    </div>
                                                ) :


                                                (
                                                    // chat history
                                                    <div>
                                                        <div className=' chatComponent chatHistory pt-4' >
                                                            <div className='agent-messages'>
                                                                {chats.map((chat, index) =>
                                                                    chat.sentByMe ? (
                                                                        <div style={{ color: '#214E8F' }}>
                                                                            <div className='d-flex justify-content-end'>
                                                                                {chat.file && chat.file.length > 0 ?
                                                                                    (chat.file.map((file) => (
                                                                                        <Box
                                                                                            className=''
                                                                                            sx={{
                                                                                                display: 'flex',
                                                                                                alignItems: 'center',
                                                                                                gap: 1,
                                                                                                padding: '8px',
                                                                                                border: '1px solid #ccc',
                                                                                                borderRadius: '6px',
                                                                                                backgroundColor: '#f5f5f5',
                                                                                                marginTop: '5px',
                                                                                                marginBottom: '5px'
                                                                                            }}
                                                                                        >
                                                                                            <InsertDriveFileIcon />
                                                                                            <div>{file.name}</div>
                                                                                        </Box>
                                                                                    ))) : (
                                                                                        <div className='d-flex justify-content-end' key={index}>
                                                                                            {chat.rawMsg.startsWith("@") ?
                                                                                                (
                                                                                                    <div className='sender mb-3 position-relative'>
                                                                                                        <img className='me-2' src={id} width={20} alt='story-id' />{chat.msg}
                                                                                                    </div>
                                                                                                ) :
                                                                                                (
                                                                                                    <div className='promptSender mb-3 position-relative d-flex justify-content-center'>
                                                                                                        {chat.msg}
                                                                                                    </div>
                                                                                                )
                                                                                            }
                                                                                        </div>
                                                                                    )
                                                                                }
                                                                            </div>

                                                                        </div>
                                                                    ) : (
                                                                        // string repsonse UI
                                                                        <div>
                                                                            {chat.agent == 'agent1' && (
                                                                                (chat.msg?.hard_stops_detected?.length == 0 ? (
                                                                                    <div className='receiver p-2 mb-3' key={index}>
                                                                                        <div className='title mb-2'>
                                                                                            User Story Title
                                                                                        </div>
                                                                                        <div className='value  mb-2'>
                                                                                            {agentResponse?.agent1?.title}
                                                                                        </div>
                                                                                        <div className='title mb-2 mt-3'>
                                                                                            INVEST Scorecard
                                                                                        </div>
                                                                                        <table className="table">
                                                                                            <thead>
                                                                                                <tr>
                                                                                                    <th scope="col">Principle</th>
                                                                                                    <th scope="col">Status</th>
                                                                                                    <th scope="col">Observation</th>
                                                                                                </tr>
                                                                                            </thead>
                                                                                            <tbody>
                                                                                                {Object.entries(chat.msg?.invest ?? {})
                                                                                                    .filter(([key]) => key !== 'verdict')
                                                                                                    .map(([principle, details], index) => (
                                                                                                        <tr key={index}>
                                                                                                            <td>{principle}</td>
                                                                                                            <td>{details.verdict}</td>
                                                                                                            <td>{details.observation}</td>
                                                                                                        </tr>
                                                                                                    ))
                                                                                                }

                                                                                                {/* Optional: show final verdict row */}
                                                                                                <tr>
                                                                                                    <td><strong className='p-0'>Overall INVEST Verdict</strong></td>
                                                                                                    <td><strong className='p-0'>{(chat?.msg)?.invest?.verdict}</strong></td>
                                                                                                </tr>
                                                                                            </tbody>
                                                                                        </table>
                                                                                        <div className='break-line my-4'></div>
                                                                                        <div className='title mb-2'>
                                                                                            ISO/ISTQB Maturity Scorecard
                                                                                        </div>
                                                                                        <table className="table">
                                                                                            <thead>
                                                                                                <tr>
                                                                                                    <th scope="col">Dimensions</th>
                                                                                                    <th scope="col">Score</th>
                                                                                                    <th scope="col">Observation</th>
                                                                                                </tr>
                                                                                            </thead>
                                                                                            <tbody>
                                                                                                {Object.entries(chat.msg?.iso ?? {})
                                                                                                    .filter(([key]) => key !== 'overall_level') // skip summary field
                                                                                                    .map(([dimension, details], index) => (
                                                                                                        <tr key={index}>
                                                                                                            <td>{dimension}</td>
                                                                                                            <td>{details.level}</td>
                                                                                                            <td>{details.observation}</td>
                                                                                                        </tr>
                                                                                                    ))
                                                                                                }

                                                                                                <tr>
                                                                                                    <td><strong>Overall ISO Level</strong></td>
                                                                                                    <td><strong>{(chat?.msg)?.iso?.overall_level}</strong></td>
                                                                                                </tr>
                                                                                            </tbody>
                                                                                        </table>

                                                                                        {/* recommendation */}
                                                                                        <div>
                                                                                            <div className='title mb-2'>Summary</div>
                                                                                            <ul>
                                                                                                {(chat.msg?.summary ?? []).map((rec, index) => (
                                                                                                    <li key={`summary-${index}`}>{rec}</li>
                                                                                                ))}

                                                                                            </ul>

                                                                                            <div className='title mb-2'>INVEST Recommendations</div>
                                                                                            <ul>
                                                                                                {(chat.msg?.recommendations?.invest ?? []).map((rec, index) => (
                                                                                                    <li key={`invest-${index}`}>{rec}</li>
                                                                                                ))}

                                                                                            </ul>

                                                                                            <div className='title mb-2'>ISO Recommendations</div>
                                                                                            <ul>
                                                                                                {(chat.msg?.recommendations?.iso ?? []).map((rec, index) => (
                                                                                                    <li key={`iso-${index}`}>{rec}</li>
                                                                                                ))}

                                                                                            </ul>
                                                                                        </div>
                                                                                    </div>
                                                                                ) : (
                                                                                    <div className='receiver p-2 mb-3' key={index}>
                                                                                        <div className='mb-1'>Analysis complete. The user story is incomplete</div>
                                                                                        <div className='hardStopError'>
                                                                                            The following items are missing.
                                                                                            <ul className='mt-3'>
                                                                                                {chat.msg.hard_stops_detected.map((item, index) => (
                                                                                                    <li key={index}>{labelMap[item]}</li>
                                                                                                ))}
                                                                                            </ul>
                                                                                        </div>
                                                                                    </div>
                                                                                ))
                                                                            )}

                                                                            {chat.agent == 'agent2' && (
                                                                                <div className='receiver p-2 mb-3' key={index}>
                                                                                    <table className="table">
                                                                                        <tbody>
                                                                                            <tr>
                                                                                                <th>Jira Issue Key</th>
                                                                                                <td>{chat.msg.uplift.jiraIssueKey}</td>
                                                                                            </tr>
                                                                                            <tr>
                                                                                                <th>Title</th>
                                                                                                <td>{chat.msg.uplift.uplifted.title}</td>
                                                                                            </tr>
                                                                                            <tr>
                                                                                                <th>Description</th>
                                                                                                <td>{chat.msg.uplift.uplifted.description}</td>
                                                                                            </tr>
                                                                                        </tbody>
                                                                                    </table>

                                                                                    <div className='title mb-2'>Acceptance Criteria</div>
                                                                                    <table className="table">
                                                                                        <thead>
                                                                                            <tr>
                                                                                                <th>ID</th>
                                                                                                <th>Text</th>
                                                                                            </tr>
                                                                                        </thead>
                                                                                        <tbody>
                                                                                            {chat.msg.uplift.uplifted.acceptanceCriteria.map((ac) => {
                                                                                                return (
                                                                                                    <tr key={ac.id}>
                                                                                                        <td>{ac.id}</td>
                                                                                                        <td>{ac.text}</td>
                                                                                                    </tr>
                                                                                                );
                                                                                            })}
                                                                                        </tbody>
                                                                                    </table>



                                                                                    <DataDisplay type="string" details={agentResponse.agent2?.data?.uplift?.uplifted?.businessValue} heading="Business Value" />

                                                                                    <DataDisplay type="list" details={agentResponse.agent2?.data?.uplift?.uplifted?.dod} heading="Definition of Done" />

                                                                                    <DataDisplay type="list" details={agentResponse.agent2?.data?.uplift?.uplifted?.dor} heading='Definition of Ready' />

                                                                                    <DataDisplay type="list" details={agentResponse.agent2?.data?.uplift?.uplifted?.testScenarios} heading="Test Case Scenarios" />

                                                                                    <DataDisplay type="table" details={agentResponse.agent2?.data?.uplift?.uplifted?.nfrs} heading="Non-Functional Requirements Specification" />

                                                                                    <div className='title mb-2'>INVEST Score</div>
                                                                                    <table className="table">
                                                                                        <thead>
                                                                                            <tr>
                                                                                                <th>Attribute</th>
                                                                                                <th>Status</th>
                                                                                            </tr>
                                                                                        </thead>
                                                                                        <tbody>
                                                                                            {Object.entries(chat.msg?.uplift?.quality?.invest_check || {}).length > 0 ? (
                                                                                                Object.entries(chat.msg.uplift.quality.invest_check).map(([key, value]) => (
                                                                                                    <tr key={key}>
                                                                                                        <td>{key}</td>
                                                                                                        <td>{value?.toString()}</td>
                                                                                                    </tr>
                                                                                                ))
                                                                                            ) : (
                                                                                                <tr>
                                                                                                    <td colSpan="2">No data available</td>
                                                                                                </tr>
                                                                                            )}

                                                                                        </tbody>
                                                                                    </table>

                                                                                    <DataDisplay type="trace table" details={agentResponse.agent2?.data?.react_trace} heading="React Trace" />
                                                                                </div>
                                                                            )}

                                                                            {chat.agent == 'agent3' && (
                                                                                <div>
                                                                                    <div className='receiver p-2 mb-3' key={index}>
                                                                                        <table className='table'>
                                                                                            <thead>
                                                                                                <tr>
                                                                                                    <th>ID</th>
                                                                                                    <th>Title</th>
                                                                                                    {/* <th>Risk</th> */}
                                                                                                    <th>Risk Impact</th>
                                                                                                    <th>Risk Probability</th>
                                                                                                    <th>Risk Type</th>
                                                                                                    <th>Preconditions</th>
                                                                                                    <th>Steps</th>
                                                                                                    <th>Expected Result</th>
                                                                                                    {/* <th>Trace.Stories</th>
                                                                                    <th>Trace.AC</th> */}
                                                                                                </tr>
                                                                                            </thead>
                                                                                            <tbody>
                                                                                                {chat.msg.data.test_cases.map((tc) => (
                                                                                                    <tr key={tc.id}>
                                                                                                        <td>{tc?.id}</td>
                                                                                                        <td>{tc?.title}</td>
                                                                                                        {/* <td>{JSON.stringify(tc?.risk?.proposed)}</td> */}
                                                                                                        <td>{tc?.risk_impact}</td>
                                                                                                        <td>{tc?.risk_probability}</td>
                                                                                                        <td>{tc?.risk_type}</td>
                                                                                                        <td>
                                                                                                            {(tc?.preconditions ?? []).map((rec, index) => (
                                                                                                                <div key={`preconditions-${index}`}>{rec}</div>
                                                                                                            ))}
                                                                                                        </td>
                                                                                                        <td>
                                                                                                            {(tc?.steps ?? []).map((rec, index) => (
                                                                                                                <div key={`steps-${index}`}>{rec}</div>
                                                                                                            ))}
                                                                                                        </td>
                                                                                                        <td>
                                                                                                            {(tc?.expected_result ?? []).map((rec, index) => (
                                                                                                                <div key={`result-${index}`}>{rec}</div>
                                                                                                            ))}
                                                                                                        </td>
                                                                                                        {/* <td>
                                                                                            {(tc?.trace.acceptance_criteria ?? []).map((rec, index) => (
                                                                                                <div key={`acceptance_criteria-${index}`}>{rec}</div>
                                                                                            ))}
                                                                                        </td>
                                                                                        <td>
                                                                                            {(tc?.trace.stories ?? []).map((rec, index) => (
                                                                                                <div key={`stories-${index}`}>{rec}</div>
                                                                                            ))}
                                                                                        </td> */}
                                                                                                    </tr>
                                                                                                ))}
                                                                                            </tbody>
                                                                                        </table>



                                                                                    </div>

                                                                                    <div className='receiver p-2 mb-3'>
                                                                                        <div className='mb-4'>Story analyzed successfully. Here’s your Excel file containing the Test Cases sheet</div>
                                                                                        <div className='mb-4 downloadbleFile d-inline-block' onClick={() => handleDownload(chat.msg?.download_url)} >{chat.msg?.download_url.split('/')[chat.msg?.download_url.split('/').length - 1]}</div>
                                                                                        <div className='mb-4'>It includes columns for <b>TC ID</b>, <b>Story ID</b>, <b>Title</b>, <b>Preconditions</b>, <b>Steps</b>, <b>Expected Result</b>, <b>Type</b>, and <b>Priority</b> — ready for QA or test management use.</div>
                                                                                    </div>
                                                                                </div>
                                                                            )}

                                                                            {chat.agent == 'agent4' && (
                                                                                <div className='receiver p-2 mb-3'>
                                                                                    <div className='mb-4'>{chat.msg.message}</div>
                                                                                    <div className='mb-4 downloadbleFile d-inline-block' onClick={() => downloadFeatureFiles(chat.msg.download_urls.feature_file)} >{chat.msg.download_urls.feature_file.split('/')[chat.msg.download_urls.feature_file.split('/').length - 1]}</div>
                                                                                </div>
                                                                            )}
                                                                            {chat.agent == 'nonAgent' && (
                                                                                <div style={{ textTransform: 'capitalize' }} >
                                                                                    {chat.msg}
                                                                                </div>)
                                                                            }
                                                                            {chat.chatStream && (
                                                                                // event stream response UI
                                                                                <div className='receiver p-2 mb-3' key={index}>
                                                                                    <div className="markdown">
                                                                                        <ReactMarkdown
                                                                                            remarkPlugins={[remarkGfm]}
                                                                                            rehypePlugins={[rehypeSanitize]}>
                                                                                            {chat.msg}
                                                                                        </ReactMarkdown>
                                                                                    </div>
                                                                                </div>
                                                                            )}
                                                                            {chat.agent == 'noData' && (
                                                                                <div className='receiver p-2 mb-3' key={index}>
                                                                                    <div className='mb-1'>Analysis complete. No Matching user story found.</div>
                                                                                    <div className='hardStopError'>
                                                                                        {chat.msg}
                                                                                    </div>
                                                                                </div>
                                                                            )}
                                                                            {chat.agent == 'serverDown' && (
                                                                                <div className='receiver p-2 mb-3' key={index}>
                                                                                    <div className='hardStopError'>
                                                                                        {chat.msg}
                                                                                    </div>
                                                                                </div>
                                                                            )}
                                                                        </div>

                                                                    ))}
                                                                <div ref={bottomRef} />


                                                                {loadingIntermediate && intermediateMsgs.length > 0 && (
                                                                    <div className='intermediate-msgs receiver p-2 mb-3 intermediate-msg'>
                                                                        {intermediateMsgs.slice(0, intermediateIndex + 1).map((msg, idx) => (
                                                                            <div key={idx} className='mt-1' >
                                                                                {msg}
                                                                                {idx === intermediateIndex ? (
                                                                                    <AnimatedDots interval={500} />
                                                                                ) : (
                                                                                    <span>...</span>
                                                                                )}
                                                                            </div>
                                                                        ))}
                                                                    </div>
                                                                )}
                                                            </div>

                                                        </div>
                                                        <div className='chatComponent'>

                                                            {showButtons && <ButtonList margin={screenshotFiles.length > 0 ? '0' : '3%'} id={selectedTestAgentDetails.title || selectedTestAgentDetails.agent_id} dynamicButtonClick={dynamicButtonClick} />}
                                                        </div>
                                                    </div>

                                                )}




                                    <div className='chatComponent'>
                                        {fileUploadError && (
                                            <div className='text-danger'>Please upload screenshots to Generate Test Cases</div>
                                        )}
                                        <div className='chat-box mt-2'>
                                            <div>
                                                <div className='pt-2 pb-4 bg-white'>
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
                                                            <div className='d-flex' style={{ gap: '10px' }}>
                                                                {screenshotFiles.length > 0 && screenshotFiles.map((file, index) => (
                                                                    <Tooltip title={file.name} arrow placement="top"
                                                                        componentsProps={{
                                                                            tooltip: {
                                                                                sx: {
                                                                                    fontSize: '10px',
                                                                                },
                                                                            },
                                                                        }}
                                                                    >
                                                                        <Box
                                                                            key={index}
                                                                            sx={{
                                                                                padding: '8px',
                                                                                border: '1px solid #ccc',
                                                                                borderRadius: '6px',
                                                                                display: 'flex',
                                                                                alignItems: 'center',
                                                                                gap: '6px',
                                                                                backgroundColor: '#f9f9f9',
                                                                                width: '150px', // ✅ Compress width
                                                                                overflow: 'hidden',
                                                                                textOverflow: 'ellipsis',
                                                                                whiteSpace: 'nowrap',
                                                                            }}
                                                                        >
                                                                            {screenshotFiles.length < 8 && <InsertDriveFileIcon fontSize="small" />}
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

                                                            <TextField
                                                                variant="standard"
                                                                placeholder="Ask anything"
                                                                fullWidth
                                                                multiline
                                                                maxRows={4}
                                                                value={prompt}
                                                                onChange={(e) => {
                                                                    const value = e.target.value;
                                                                    setPrompt(value);
                                                                    value.startsWith("@") ? setPromptValue(value) : '';
                                                                }}

                                                                onKeyDown={submit}
                                                                InputProps={{
                                                                    disableUnderline: true,
                                                                }}
                                                                sx={{ marginBottom: '15px' }}
                                                            />
                                                            <Box sx={{ display: 'flex', alignItems: 'justify', justifyContent: 'space-between' }}>
                                                                <div className='d-flex gap-2 align-items-center'>
                                                                    <img className='toolsIcon cursor-pointer me-2' src={add} onClick={handleFileClick} />

                                                                    <input
                                                                        type="file"
                                                                        multiple
                                                                        accept="image/*"
                                                                        ref={fileInputRef}
                                                                        style={{ display: 'none' }}
                                                                        onChange={handleFileChange}
                                                                    />
                                                                    <img className='toolsIcon cursor-pointer me-2' src={tools} /> Tools



                                                                </div>
                                                                <div className='d-flex gap-2 align-items-center'>
                                                                    <img className='toolsIcon cursor-pointer me-2' src={pencil} />
                                                                    {/* <img className='toolsIcon cursor-pointer' src={send} onClick={() => submitPrompt(prompt)} /> */}

                                                                    {
                                                                        loading ? (<StopCircleIcon className='cursor-pointer' sx={{ fontSize: 24 }} onClick={cancelChatStream} />) : (<img className='toolsIcon cursor-pointer' src={send} onClick={() => submitPrompt(prompt)} />)
                                                                    }


                                                                </div>
                                                            </Box>
                                                        </Box>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}

                </div>)
            )}
        </>
    );


}

