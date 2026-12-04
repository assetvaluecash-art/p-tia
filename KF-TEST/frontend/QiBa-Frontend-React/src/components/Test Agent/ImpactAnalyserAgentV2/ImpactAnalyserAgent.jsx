import React, { useState, useRef, useEffect } from "react";
import { TextField, Box } from '@mui/material';
import add from '../../../assets/add.svg';
import pencil from '../../../assets/pencil.svg';
import send from '../../../assets/arrow-up-gradient.svg';
import tools from '../../../assets/tools.svg';
import back from '../../../assets/back.svg';
import idPng from '../../../assets/images/agentId.png';
import { useSelector, useDispatch } from "react-redux";
import { ReactSVG } from 'react-svg';
import StopCircleIcon from '@mui/icons-material/StopCircle';
import Step1 from './Step1';
import AnimatedDots from "../AnimatedDots";
import TableStep from './TableStep';
import { setSelectedTestAgentDetails } from "../testAgentSlice";
import RelationshipRiskTable from "./RelationshipRiskTable";

const intermediateText = {
    'Step1': ['Analyzing user story', 'Aligning to domain ontology', 'Lexical standardisation'],
    'Step3': ['Generating test ideas for the change story'],
    'Step4': ['Generating test cases for the change story']

};

const mockData = {
    "story_id": null,
    "original_story": "User Story: Revised asset allocation cap - Equity Allocation Cap for Moderate IRP\nStory Type: Change Request\nEpic/Feature: Risk profile Enhancements\nPriority: High\n\nAs a Portfolio Management System, I want to revise the equity allocation cap for clients with a Moderate IRP from 60% to 50%.\nSo ALL THE INVESTMENT strategy recommendations, asset allocations, and order placements comply with the ALL THE updated product suitability rule, if breaches the rule, it must be rejected with appropriate reason codes.\nRebalancing jobs should auto-correct portfolios exceeding the new limit.",
    "domain_tags": [
        { "term": "Equity Allocation Cap", "canonical": "Equity Allocation Cap", "source": "Glossary_Match" },
        { "term": "IRP", "canonical": "Investment Risk Profile", "source": "LLM_Suggested" },
        { "term": "Investment strategy", "canonical": "Investment Strategy", "source": "LLM_Suggested" },
        { "term": "asset allocations", "canonical": "Asset Allocation", "source": "Glossary_Match" },
        { "term": "order placements", "canonical": "Trade Order", "source": "LLM_Suggested" },
        { "term": "suitability rule", "canonical": "Suitability Rule", "source": "Glossary_Match" },
        { "term": "Rebalancing jobs", "canonical": "Rebalancing Job", "source": "Glossary_Match" },
        { "term": "portfolios", "canonical": "Portfolio", "source": "LLM_Suggested" },
        { "term": "limit", "canonical": "Parameter Limit", "source": "LLM_Suggested" }
    ],
    "prioritized_impact_paths": [
        {
            "a_id": 3,
            "a_name": "Risk Profiling & Suitability Assessment",
            "r_type": "AFTER",
            "b_id": 4,
            "b_name": "Investment Strategy Proposal",
            "contrib_score": 0.252,
            "risk_weight": 0.5,
            "testcase_ids": "x,y,z",
            "incident_ids": "y1,y2,y3",
            "defect_ids": "z1,z2,z3"
        },
        {
            "a_id": 5,
            "a_name": "Client Onboarding & KYC Verification",
            "r_type": "BEFORE",
            "b_id": 6,
            "b_name": "Account Setup & Configuration",
            "contrib_score": 0.318,
            "risk_weight": 0.7,
            "testcase_ids": "t1,t2,t3",
            "incident_ids": "i1,i2,i3",
            "defect_ids": "d1,d2,d3"
        },
        {
            "a_id": 7,
            "a_name": "Portfolio Performance Monitoring",
            "r_type": "AFTER",
            "b_id": 8,
            "b_name": "Rebalancing & Optimization",
            "contrib_score": 0.276,
            "risk_weight": 0.6,
            "testcase_ids": "p1,p2,p3",
            "incident_ids": "q1,q2,q3",
            "defect_ids": "r1,r2,r3"
        }
    ],
    "test_ideas": [
        "Verify new 50% equity cap is enforced for Moderate Risk profiles.",
        "Ensure existing portfolios with >50% equity are adjusted correctly.",
        "Validate order placement attempts exceeding 50% equity cap are rejected."
    ]
};

export default function ImpactAnalyserAgent({ apiUrl, backToHome }) {
    const BASE_NEW_URL = import.meta.env.VITE_AGENT_STREAM_API_URL;
    const V2_BASE_URL = import.meta.env.VITE_AGENT_V2_API_URL;
    const [tokens, setTokens] = useState([]);
    const [loading, setLoading] = useState(false);
    const [msgLoading, setMsgLoading] = useState(false);
    const abortControllerRef = useRef(null);

    const { selectedTestAgentDetails } = useSelector((state) => state.testAgent);
    const [inputVal, setInputVal] = useState('');
    const [chats, setChats] = useState([]); // ✅ now holds hideButton per chat
    const [currentStep, setCurrentStep] = useState('Step1');
    const [loadingIntermediate, setLoadingIntermediate] = useState(false);
    const [intermediateMsgs, setIntermediateMsgs] = useState([]);
    const [intermediateIndex, setIntermediateIndex] = useState(0);
    const [selectedTestIdeas, setSelectedTestIdeas] = useState([]);
    const [apiCallRes, setApiCallRes] = useState({ step1: '', step2: '', step3: '', step4: '' });
    const dispatch = useDispatch();

    const fetchStream = async (inputText) => {
        setLoading(true);
        setTokens([]);
        setCurrentStep('Step1');
        abortControllerRef.current = new AbortController();

        try {
            const res = await fetch(apiUrl, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ change_user_story: inputText }),
                signal: abortControllerRef.current.signal,
            });

            if (!res.ok) throw new Error(`HTTP error! Status: ${res.status}`);

            const data = await res.json();

            setChats(prev => [
                ...prev,
                {
                    id: Date.now().toString(),
                    sentByMe: false,
                    msg: data,
                    showLabel: false,
                    show: true,
                    step: 'step1',
                    hideButton: false
                },
            ]);

            setApiCallRes({ ...apiCallRes, step1: data, step2: data });

        } catch (error) {
            console.error("API failed, showing fallback data:", error);
            setChats(prev => [
                ...prev,
                {
                    id: Date.now().toString(),
                    sentByMe: false,
                    msg: JSON.stringify({ original_story: '', domain_tags: [] }),
                    showLabel: false,
                    show: true,
                    step: 'step1',
                    hideButton: true
                },
            ]);
            setApiCallRes({ ...apiCallRes, step1: 'Api Failed', step2: 'Api Failed' });
        } finally {
            setLoadingIntermediate(false);
            setIntermediateMsgs([]);
            setIntermediateIndex(0);
            setLoading(false);
            setMsgLoading(false);
        }
    };

    const submitValue = () => {
        if (!inputVal.trim()) return;

        const userMessage = {
            id: Date.now().toString(),
            sentByMe: true,
            msg: inputVal.trim(),
            showLabel: false,
            show: true
        };
        setChats(prev => [...prev, userMessage]);
        setMsgLoading(true);
        startIntermediateMessages('Step1');
        fetchStream(inputVal.trim());
        setInputVal("");
    };

    const prepareImpactPathGridData = (data) => {
        const impactPaths = data.prioritized_impact_paths || [];
        const columns = [
            { field: 'id', headerName: 'S.No', flex: 1 },
            { field: 'impactPath', headerName: 'Impact Path', flex: 4 },
            { field: 'relationship', headerName: 'Relationship', flex: 1.5 },
            { field: 'testCaseIds', headerName: 'Test Case Ids', flex: 2 },
            { field: 'incidentIds', headerName: 'Incident Ids', flex: 1.5 },
            { field: 'defectIds', headerName: 'Defect Ids', flex: 1.5 },
        ];


        const rows = impactPaths.map((item, index) => ({
            id: String(index + 1).padStart(3, '0'),
            impactPath: `${item.subfunction} ⟶ ${item.target_subfunction}`,
            relationship: item.relationship_type || '',
            testCaseIds: item.regressions_testcase_ids || '',
            incidentIds: item.regressions_incident_ids || '',
            defectIds: item.regressions_defect_ids || ''
        }));

        return { columns, rows };
    };


    const prepareTestCaseGridData = (data) => {
        const testCases = data || [];
        const columns = [
            { field: 'id', headerName: 'TC_ID', flex: 1 },
            { field: 'title', headerName: 'Title', flex: 4 },
            { field: 'riskImpact', headerName: 'RiskImpact', flex: 1.5 },
            { field: 'executionPriority', headerName: 'ExecutionPriority', flex: 2 },
            {
                field: 'preconditions',
                headerName: 'Precondition',
                flex: 2,
                renderCell: (params) => (
                    <ul style={{ margin: 0, paddingLeft: '16px' }}>
                        {params.value?.map((item, idx) => <li key={idx}>{item}</li>)}
                    </ul>
                )
            },
            {
                field: 'test_steps',
                headerName: 'TestSteps',
                flex: 2,
                renderCell: (params) => (
                    <ul style={{ margin: 0, paddingLeft: '16px' }}>
                        {params.value?.map((item, idx) => <li key={idx}>{item}</li>)}
                    </ul>
                )
            },
            {
                field: 'expected_results',
                headerName: 'ExpectedResult',
                flex: 2,
                renderCell: (params) => (
                    <ul style={{ margin: 0, paddingLeft: '16px' }}>
                        {params.value?.map((item, idx) => <li key={idx}>{item}</li>)}
                    </ul>
                )
            }
        ];


        const rows = testCases.map((item) => ({
            id: item.tc_id || '',
            title: item.title || '',
            riskImpact: item.risk_impact || '',
            executionPriority: item.execution_priority || '',
            preconditions:  item.preconditions || [],
            test_steps: item.test_steps || [],
            expected_results: item.expected_results || []
        }));
        

        return { columns, rows };
    };

    const step3DataFormat = (data) => {
        const testIdeas = data.test_ideas || [];
        const columns = [
            { field: 'id', headerName: 'S.No', width: 150, headerAlign: 'left' },
            { field: 'testIdea', headerName: 'Test Ideas', flex: 1, headerAlign: 'left' }
        ];
        const rows = testIdeas.map((idea, index) => ({
            // id: idea.tc_id,
            // testIdea: idea.title
            id: `TI-${String(index + 1).padStart(4, '0')}`,
            testIdea: idea
        }));
        return { columns, rows };
    };


    const saveTableStepData = async (chatId) => {
        setLoading(true);
        abortControllerRef.current = new AbortController();

        try {
            const data = apiCallRes?.step2;
            if (data === 'Api Failed') throw new Error('API Step 2 failed');

            const { columns, rows } = prepareImpactPathGridData(data);

            setChats(prev => [
                ...prev,
                {
                    id: Date.now().toString(),
                    sentByMe: false,
                    msg: JSON.stringify({ columns, rows }),
                    showLabel: false,
                    show: false,
                    step: 'step2',
                    hideButton: false,
                },
            ]);


            setChats(prev =>
                prev.map(chat =>
                    chat.id === chatId ? { ...chat, hideButton: true } : chat
                )
            );

        } catch (error) {
            console.error("Error calling API:", error);
            setChats(prev =>
                prev.map(chat =>
                    chat.id === chatId ? { ...chat, hideButton: true } : chat
                )
            );
        } finally {
            setLoading(false);
        }
    };

    const step3Api = async (data, chatId) => {
        setCurrentStep('Step3');
        startIntermediateMessages('Step3');
        setLoading(true);
        try {
            const payload = apiCallRes?.step1;

            const response = await fetch(`${V2_BASE_URL}/impact/contextual-test-ideas`, {
                method: 'POST',
                headers: {
                    'accept': 'application/json',
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(payload),
            });

            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            const result = await response.json();
            const formattedData = step3DataFormat(result);
            setChats(prev => [
                ...prev,
                {
                    id: Date.now().toString(),
                    sentByMe: false,
                    msg: JSON.stringify(formattedData),
                    step: 'step3',
                    showLabel: false,
                    show: true,
                    hideButton: false,
                },
            ]);

            setApiCallRes({ ...apiCallRes, step3: result });


            setChats(prev =>
                prev.map(chat =>
                    chat.id === chatId ? { ...chat, hideButton: true } : chat
                )
            );

        } catch (error) {
            console.error('Step 3 failed:', error);
            setChats(prev => [
                ...prev,
                {
                    id: Date.now().toString(),
                    sentByMe: false,
                    msg: JSON.stringify({ rows: [], columns: [] }),
                    showLabel: false,
                    show: false,
                    step: 'step3fail',
                    hideButton: true
                },
            ]);
            setApiCallRes({ ...apiCallRes, step3: 'Api Failed' });
        } finally {
            setLoadingIntermediate(false);
            setIntermediateMsgs([]);
            setIntermediateIndex(0);
            setLoading(false);
            setMsgLoading(false);
        }
    };
    const step4Api = async (data,chatId) => {
        setCurrentStep('Step4');
        startIntermediateMessages('Step4');
        setLoading(true);
        let obj = apiCallRes?.step3;
        
        // Normalize selected ideas (remove trailing periods and trim)
        const selectedTexts = selectedTestIdeas.map(item => item.testIdea.trim());
        // Filter API response
        if(selectedTexts.length != 0){
            obj.test_ideas = obj.test_ideas.filter(idea =>
                selectedTexts.some(sel => sel.toLowerCase() === idea.trim().toLowerCase())
            );
        }
        try {
            const payload = apiCallRes?.step3;
            const response = await fetch(`${V2_BASE_URL}/impact/test-case-stream`, {
                method: 'POST',
                headers: {
                    'accept': 'application/json',
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(obj),
            });
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
          
        const reader = response.body.getReader();
        const decoder = new TextDecoder('utf-8');
        let buffer = '';
        
        while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            buffer += decoder.decode(value, { stream: true });

            const parts = buffer.split('\n');
            for (let i = 0; i < parts.length - 1; i++) {
                const chunkStr = parts[i].trim();
                if (!chunkStr) continue;

                try {
                    const chunk = JSON.parse(chunkStr);
                    
                    if (chunk.event === 'report_generated') {
                        continue; 
                    }

                    if (chunk.event === 'batch_start' || chunk.event === 'batch_end') {
                        continue;
                    }

                    if (chunk.test_cases) {
                        const { columns, rows } = prepareTestCaseGridData(chunk.test_cases);
                        setChats(prev => {
                            const updated = [...prev];
                            const index = updated.findIndex(e => e.step === 'step4');
                            console.log(index)
                            if (index !== -1) {
                                    const oldMsg = JSON.parse(updated[index].msg);
                                    const mergedRows = [
                                        ...(oldMsg.rows || []),
                                        ...rows.filter(r => !oldMsg.rows.some(or => or.id === r.id)) // avoid duplicates
                                    ];
                                    console.log(mergedRows)
                                    updated[index] = {
                                        ...updated[index],
                                        msg: JSON.stringify({ columns, rows: mergedRows }),
                                        show: true,
                                        hideButton: false
                                    };

                            }else{
                                    updated.push({
                                        id: Date.now().toString(),
                                        sentByMe: false,
                                        msg: JSON.stringify({ columns, rows }),
                                        step: 'step4',
                                        showLabel: false,
                                        show: true,
                                        hideButton: false
                                    });

                            }
                            return updated;

                        })
                    }
                } catch (err) {
                    console.warn('Invalid JSON chunk:', chunkStr);
                }
            }
            buffer = parts[parts.length - 1]; // Keep incomplete chunk
        }


        // Final cleanup
        setApiCallRes({ ...apiCallRes, step3: 'Streaming Complete' });
        setChats(prev =>
            prev.map(chat =>
                chat.id === chatId ? { ...chat, hideButton: true } : chat
            )
        );

        } catch (error) {
            setChats(prev => [
                ...prev,
                {
                    id: Date.now().toString(),
                    sentByMe: false,
                    msg: JSON.stringify({ rows: [], columns: [] }),
                    showLabel: false,
                    show: false,
                    step: 'step3fail',
                    hideButton: true
                },
            ]);
            setApiCallRes({ ...apiCallRes, step3: 'Api Failed' });
        } finally {
            setLoadingIntermediate(false);
            setIntermediateMsgs([]);
            setIntermediateIndex(0);
            setLoading(false);
            setMsgLoading(false);
        }

    }

    const handleKeyDown = (e) => {
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            submitValue();
        }
    };

    const startIntermediateMessages = (data) => {
        const steps = intermediateText[data] || [];
        setIntermediateMsgs(steps);
        setIntermediateIndex(0);
        setLoadingIntermediate(true);

        let index = 0;
        const interval = setInterval(() => {
            if (index < steps.length - 1) {
                index++;
                setIntermediateIndex(index);
            } else {
                clearInterval(interval);
            }
        }, 10000);
    };

    useEffect(() => console.log(), [chats]);


    return (
        <div className='chat-box' style={{ position: "relative", minHeight: "100vh", paddingBottom: "120px", maxWidth: '100vw' }}>
            <div className='header' style={{ margin: '-10px' }}>
                <div className='d-flex align-items-center'>
                    <div className='back-outline me-3'>
                        <ReactSVG className='header-icon cursor-pointer' src={back} onClick={() => {
                            backToHome();
                            dispatch(setSelectedTestAgentDetails({ "agent_id": 0 }));
                        }} />
                    </div>
                    <div>{selectedTestAgentDetails.title}</div>
                </div>
            </div>

            <div className="px-3 mt-4">
                <div
                    style={{
                        maxHeight: '60vh',
                        overflowY: 'auto',
                        scrollbarWidth: 'none',
                        msOverflowStyle: 'none',
                        // padding: '16px',
                        backgroundColor: '#fff',
                        marginTop: '16px',
                    }}
                    className="custom-scroll-container"
                >
                    {/* <RelationshipRiskTable /> */}

                    {chats.map(({ id, sentByMe, msg, step, hideButton }) => (
                        <div key={id} style={{ marginBottom: '12px', marginTop: '10px', textAlign: sentByMe ? 'right' : 'left' }}>

                            {step === 'step1' ? (
                                <Step1
                                    data={msg}
                                    proceed={() => saveTableStepData(id)}
                                    hideButton={hideButton}
                                />
                            ) : step === 'step2' ? (
                                <TableStep
                                    label='Here are the impacted paths for regression'
                                    heading='Impacted Paths'
                                    {...JSON.parse(msg)}
                                    buttonLabel='Generate Test Ideas for Change Story'
                                    showCheck={false}
                                    hideButton={hideButton || currentStep === 'step3'}
                                    onButtonClick={(data) => step3Api(data, id)}
                                    downloadAll={true}
                                // onButtonClick={(data) => console.log(data, id)}
                                />
                            ) : step === 'step3' ? (
                                <TableStep
                                    label='These are the test ideas generated to validate the change :'
                                    heading='Test Ideas for Change Story'
                                    {...JSON.parse(msg)}
                                    buttonLabel='Generate Test Cases'
                                    showCheck={true}
                                    hideButton={hideButton}
                                    onButtonClick={(data) => step4Api(data,id)}
                                    onCheckBoxChecked={(data)=> setSelectedTestIdeas(data)}
                                    downloadAll={false}
                                />
                            ): step === 'step4' ? (
                                <TableStep
                                    label=''
                                    heading='Generated Test Case'
                                    {...JSON.parse(msg)}
                                    buttonLabel=''
                                    showCheck={true}
                                    hideButton={hideButton}
                                    onButtonClick={(data) =>console.log(data)}
                                    downloadAll={true}
                                />
                            ) : (
                                <div className='chatHistory'>
                                    <div className='agent-messages' style={{ height: 'auto' }}>
                                        <div className='d-flex justify-content-end'>
                                            <div className='sender mb-3 position-relative' style={{ maxWidth: '75%' }}>
                                                <img className='me-2' src={idPng} width={20} alt='story-id' />{msg}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    ))}

                    {loadingIntermediate && intermediateMsgs.length > 0 && (
                        <div className='intermediate-msgs receiver p-2 mb-3 intermediate-msg'>
                            {intermediateMsgs.slice(0, intermediateIndex + 1).map((msg, idx) => (
                                <div key={idx} className='mt-1'>
                                    {msg}
                                    {idx === intermediateIndex ? <AnimatedDots interval={500} /> : <span>...</span>}
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            <div className='chat-box-impact-analyzer' style={{ marginLeft: '7%', marginRight: '7%' }}>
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
                            <TextField
                                variant="standard"
                                placeholder="Ask anything"
                                fullWidth
                                multiline
                                maxRows={4}
                                value={inputVal}
                                onChange={(e) => setInputVal(e.target.value)}
                                onKeyDown={handleKeyDown}
                                InputProps={{
                                    disableUnderline: true,
                                }}
                                sx={{ marginBottom: '15px' }}
                            />
                            <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                                <div className='d-flex gap-2 align-items-center'>
                                    <img className='toolsIcon cursor-pointer me-2' src={add} />
                                    <img className='toolsIcon cursor-pointer me-2' src={tools} /> Tools
                                </div>
                                <div className='d-flex gap-2 align-items-center'>
                                    <img className='toolsIcon cursor-pointer me-2' src={pencil} />
                                    {msgLoading
                                        ? <StopCircleIcon className='cursor-pointer' sx={{ fontSize: 24 }} onClick={() => abortControllerRef.current?.abort()} />
                                        : <img className='toolsIcon cursor-pointer' src={send} onClick={submitValue} />}
                                </div>
                            </Box>
                        </Box>
                    </div>
                </div>
            </div>
        </div>
    );
}
