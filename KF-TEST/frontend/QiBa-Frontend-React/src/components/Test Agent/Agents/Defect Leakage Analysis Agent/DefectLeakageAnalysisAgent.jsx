import React, { useState, useRef, useEffect } from "react";
import { TextField, Box, Button, CircularProgress } from '@mui/material';
import StopCircleIcon from '@mui/icons-material/StopCircle';
import { ReactSVG } from 'react-svg';
import add from '../../../../assets/add.svg';
import pencil from '../../../../assets/pencil.svg';
import send from '../../../../assets/arrow-up-gradient.svg';
import tools from '../../../../assets/tools.svg';
import upload from '../../../../assets/upload.svg';
import copy from '../../../../assets/copy-story-id.svg';
import back from '../../../../assets/back.svg';
import jiraLinkPng from '../../../../assets/images/jiraLinkPng.png';
import { setSelectedTestAgentDetails } from "../../testAgentSlice";
import { useSelector, useDispatch } from "react-redux";
import AnimatedDots from "../../AnimatedDots";
import CloseIcon from '@mui/icons-material/Close';
import InsertDriveFileIcon from '@mui/icons-material/InsertDriveFile';
import FlowChart from "./FlowChart";
import { convertStepsToNodeData } from "./defectLeakageFeatures";
import LandingPage from "../../LandingPage/LandingPage";


import startRun from './../../../../assets/defectleakage/startRun.svg'
import di from "./../../../../assets/defectleakage/di.svg";
import ipd from "./../../../../assets/defectleakage/ipd.svg";
import li from "./../../../../assets/defectleakage/li.svg";
import mti from "./../../../../assets/defectleakage/mti.svg";
import odc from "./../../../..//assets/defectleakage/odc.svg";
import rca from "./../../../../assets/defectleakage/rca.svg";
import rg from "./../../../../assets/defectleakage/rg.svg";
import validation from "./../../../../assets/defectleakage/validation.svg";
import getUserDataFromLocalStorage from "../../../LocalStorage/localStorageService";




const baseURL = import.meta.env.VITE_AGENT_DLA_API_URL

const intermediateText = {
    'Step1': ['Analyze leakage trends', 'Reviewing RCA comments', 'Analyzing defect patterns'],

};
const landingPageSteps = [
    {
        id: "1",
        title: "Start Run",
        functionality: "Except JIRA link or Excel upload as input",
        underTheHood: "Source selection, run context creation",
        icon: startRun,
    },
    {
        id: "2",
        title: "Defect Ingest",
        functionality: "Ingests defects for analysis",
        underTheHood: "API pull / file parse, schema alignment",
        icon: di,
    },
    {
        id: "3",
        title: "Validation",
        functionality: "Filters only eligible defects",
        underTheHood: "Closed status checks, mandatory field validation",
        icon: validation,
    },
    {
        id: "4",
        title: "RCA Normalization",
        functionality: "Determines standardized root cause",
        underTheHood: "RCA inference + normalization to control set",
        icon: rca,
    },
    {
        id: "5",
        title: "ODC Classification",
        functionality: "Applies industry standard defect taxonomy",
        underTheHood: "Orthogonal Defect Categorization (Type & Trigger)",
        icon: odc,
    },
    {
        id: "6",
        title: "Ideal Phase Detection",
        functionality: "Determines where defect should have been detected",
        underTheHood: "Phase inference rules based on RCA + ODC",
        icon: ipd,
    },
    {
        id: "7",
        title: "Leakage Identification",
        functionality: "Identifies process leakage",
        underTheHood: "Actual vs ideal phase comparison",
        icon: li,
    },
    {
        id: "8",
        title: "Missed Test Inference",
        functionality: "Infers missing test coverage",
        underTheHood: "Test pattern and function mapping",
        icon: mti,
    },
    {
        id: "9",
        title: "Report Generation",
        functionality: "Generates impact, improvements & hotspot insights",
        underTheHood: "Aggregation, scoring, export",
        icon: rg,
    },
];

export default function DefectLeakageAnalysisAgent({ backToHome, title = "", desc = "" }) {

    const [inputVal, setInputVal] = useState('');
    const [chats, setChats] = useState([]);
    const [msgLoading, setMsgLoading] = useState(false);
    const [loadingIntermediate, setLoadingIntermediate] = useState(false);
    const [intermediateMsgs, setIntermediateMsgs] = useState([]);
    const [intermediateIndex, setIntermediateIndex] = useState(0);
    const [fileName, setFileName] = useState('')
    const [fileData, setFileData] = useState()
    const [error, setError] = useState("")
    const [errorValidation, setErrorValidation] = useState("")
    const [enableCheckStatus, setEnableCheckStatus] = useState(true)
    const [shouldScroll, setShouldScroll] = useState(true);
    const [runningRunId, setRunningRunId] = useState(null);
    const [token, setToken] = useState(() => getUserDataFromLocalStorage().authToken);





    const { selectedTestAgentDetails } = useSelector((state) => state.testAgent);

    const dispatch = useDispatch();

    const fileInputRef = useRef(null);
    const bottomRef = useRef(null);
    const skipNextScrollRef = useRef(false);

    //Do not remove for auto scroll facility in pending
    useEffect(() => {
        // if (!shouldScroll) {
        //     setShouldScroll(true);
        //     return;
        // }
        if (skipNextScrollRef.current) {
            skipNextScrollRef.current = false;
            return;
        }

        if (bottomRef.current) {
            // bottomRef.current.scrollTop = bottomRef.current.scrollHeight;
            bottomRef.current?.scrollTo({
                top: bottomRef.current.scrollHeight,
                behavior: "smooth",
            });
        }
    }, [chats]);


    useEffect(() => {
        if (inputVal.startsWith('@'))
            setErrorValidation('')
    }, [inputVal])

    const handleUploadClick = () => {
        if (fileInputRef.current) {
            fileInputRef.current.value = "";
        }
        fileInputRef.current.click();
    };

    const handleCheckStatus = async (run_id) => {
        if (runningRunId === run_id) return;

        setRunningRunId(run_id);
        try {
            await getInvokeStatus(run_id, true);
        } catch (err) {
            console.error(err);
        } finally {
            setRunningRunId(null);
        }
    };



    const handleFileChange = (event) => {
        const file = event.target.files[0];

        if (file) {
            setFileName(file.name)
            setFileData(file)
            setErrorValidation('')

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
        }, 5000);
    };


    const handleKeyDown = (e) => {
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            sortCall();
        }
    };

    const sortCall = () => {
        if (inputVal.startsWith('@')) {

            const userMessage = {
                id: Date.now().toString(),
                sentByMe: true,
                fileName: fileName ? fileName.trim() : '',
                msg: inputVal.trim(),
                fileData: fileData,
                showLabel: false,
                show: true,
                error: false
            };
            setChats(prev => [...prev, userMessage]);
            setMsgLoading(true);
            const fileNameTemp = fileName
            const inputValTemp = inputVal
            const fileDataTemp = fileData
            setInputVal("");
            setFileName('')
            setFileData()
            getInvokeStatus(inputValTemp.slice(1));


        }
        else {
            fileName ? submitValue() : setErrorValidation("Please Upload  File")
        }
    }

    const getInvokeStatus = async (id, overwrite = false) => {

        if (overwrite) {
            skipNextScrollRef.current = true;
        }
        const url = `${baseURL}/agents/${id}/status`;

        try {
            const response = await fetch(url, {
                method: "GET",
                headers: {
                    accept: "application/json",
                    'Authorization': `Bearer ${token}`
                },

            });

            if (!response.ok) {
                throw new Error(`Request failed: ${response.status}`);
            }

            const data = await response.json();



            setChats(prev => {
                if (overwrite) {
                    return prev.map(chat =>
                        chat.run_id === id
                            ? {
                                ...chat,
                                sentByMe: false,
                                fileName: "",
                                fileData: "",
                                msg: data,
                                showLabel: false,
                                show: true,
                                error: false,
                                flowDiagram: true,
                                flowDiagramMsg: convertStepsToNodeData(data),
                                run_id: id,
                                showUpdateButton: data?.last_completed_step === 'report_generation' ? false : true,
                            }
                            : chat
                    );
                }


                return [
                    ...prev,
                    {
                        id: Date.now().toString(),
                        sentByMe: false,
                        fileName: "",
                        fileData: "",
                        msg: data,
                        showLabel: false,
                        show: true,
                        error: false,
                        flowDiagram: true,
                        flowDiagramMsg: convertStepsToNodeData(data),
                        run_id: id,
                        showUpdateButton: data?.last_completed_step === 'report_generation' ? false : true,
                    },
                ];
            });

            setMsgLoading(false);
            setLoadingIntermediate(false);

            if (data?.last_completed_step === 'report_generation') {

                downloadWealthMgmtReport(id)
                downloadXlsWealthMgmtReport(id)
            }





        } catch (error) {
            setMsgLoading(false);
            setLoadingIntermediate(false);
            skipNextScrollRef.current = true;

            setChats(prev => {
                const existingIndex = prev.findIndex(chat => chat.run_id === id);

                if (overwrite && existingIndex !== -1) {
                    const updatedChats = [...prev];
                    updatedChats[existingIndex] = {
                        ...updatedChats[existingIndex],
                        sentByMe: false,
                        fileName: "",
                        fileData: "",
                        msg: `${error?.response?.data?.detail || 'Unknown Error'}, Please Try Again!`,
                        showLabel: false,
                        show: true,
                        error: true,
                        run_id: id,
                        flowDiagram: false,
                        flowDiagramMsg: {},
                    };
                    return updatedChats;
                }


                return [
                    ...prev,
                    {
                        id: Date.now().toString(),
                        sentByMe: false,
                        fileName: "",
                        fileData: "",
                        msg: `${error?.response?.data?.detail || 'Unknown Error'}, Please Try Again!`,
                        showLabel: false,
                        show: true,
                        error: true,
                        run_id: id,
                        flowDiagram: false,
                        flowDiagramMsg: {},
                    },
                ];
            });
        }
    };

    const downloadWealthMgmtReport = (id) =>
        downloadWealthMgmtReportBase({
            id,
            endpoint: (id) => `/agents/${id}/report/word`,
            defaultFileName: "report.docx",
            stateKey: "fileDownloadDetails",
        });

    const downloadXlsWealthMgmtReport = (id) =>
        downloadWealthMgmtReportBase({
            id,
            endpoint: (id) => `/agents/${id}/report/master`,
            defaultFileName: "report.xlsx",
            stateKey: "fileXlsDownloadDetails",
        });




    const downloadWealthMgmtReportBase = async ({
        id,
        endpoint,
        defaultFileName,
        stateKey,
    }) => {
        const url = `${baseURL}${endpoint(id)}`;

        try {
            const response = await fetch(url, {
                method: "GET",
                headers: {
                    Accept: "application/json",
                    Authorization: `Bearer ${token}`,
                },
            });

            if (!response.ok) {
                throw new Error(`API failed with status ${response.status}`);
            }
            const fileName =
                response.headers.get("x-file-name") || defaultFileName;
            console.log(response.headers.get("x-file-name"))


            const blob = await response.blob();

            skipNextScrollRef.current = true;

            setChats(prev =>
                prev.map(chat =>
                    chat.run_id === id
                        ? {
                            ...chat,
                            [stateKey]: {
                                sentByMe: false,
                                fileName,
                                fileData: blob,
                                msg: fileName,
                                showLabel: false,
                                show: true,
                                error: false,
                                flowDiagram: false,
                                flowDiagramMsg: null,
                                downloadFile: true,
                                showUpdateButton: false,
                            },
                            showUpdateButton: false,
                        }
                        : chat
                )
            );
        } catch (error) {
            skipNextScrollRef.current = true;
            console.error("Download failed:", error);
            throw error;
        }
    };



    const submitValue = () => {

        const userMessage = {
            id: Date.now().toString(),
            sentByMe: true,
            fileName: fileName ? fileName.trim() : '',
            msg: inputVal.trim(),
            fileData: fileData,
            showLabel: false,
            show: true,
            error: false
        };
        setChats(prev => [...prev, userMessage]);
        setMsgLoading(true);
        startIntermediateMessages('Step1');
        const fileNameTemp = fileName
        const inputValTemp = inputVal
        const fileDataTemp = fileData
        setInputVal("");
        setFileName('')
        setFileData()

        agentCall(inputValTemp, fileNameTemp, fileDataTemp)


    }

    const handlePaste = async () => {
        try {
            const text = await navigator.clipboard.readText();
            setInputVal(text)
        } catch (err) {
            console.error('Failed to read clipboard contents: ', err);
        }
    };

    const agentCall = async (inputVal, fileName, fileData) => {

        async function callEventAPI(inputVal, fileName, fileData) {


            const formData = new FormData();

            formData.append("file", fileData);
            formData.append("config_json", "");


            try {
                const response = await fetch(`${baseURL}/agents/upload`, {
                    method: "POST",

                    headers: {
                        accept: "application/json",
                        'Authorization': `Bearer ${token}`
                    },
                    body: formData,
                });


                if (!response.ok) {
                    handleError(response.status, response.statusText);
                    return;
                }

                const jsonData = await response.json();

                setChats(prev => [
                    ...prev,
                    {
                        id: Date.now().toString(),
                        sentByMe: false,
                        fileName: '',
                        fileData: '',
                        msg: jsonData,
                        showLabel: false,
                        show: true,
                        error: false
                    },
                ]);
                setMsgLoading(false);
                setLoadingIntermediate(false);


            } catch (error) {
                console.error("Fetch failed:", error);
                setMsgLoading(false);
                setLoadingIntermediate(false);

                handleError("NETWORK_ERROR", error?.response?.data?.detail)


            }
        }

        const handleError = (status = "Unknown Error", message) => {
            setError(status + ", Please Try Again !");

            setChats(prev => [
                ...prev,
                {
                    id: Date.now().toString(),
                    sentByMe: false,
                    fileName: '',
                    fileData: '',
                    msg: (typeof message == "string") ? (message || "Something went wrong") + " , Please Try Again !" : "Unknown Error , Please Try Again",
                    showLabel: false,
                    show: true,
                    error: true
                },
            ]);
        };

        await callEventAPI(inputVal, fileName, fileData);
    };


    const downloadFromBlob = (blob, fileName) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = fileName;
        a.click();
        URL.revokeObjectURL(url);
    }




    return (

        <>
            <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileChange}
                style={{ display: "none" }}
            />
            <div className='header' style={{ margin: '-10px' }}>
                <div className='d-flex align-items-center'>
                    <div className='back-outline me-3'>
                        <ReactSVG className='header-icon cursor-pointer' src={back} onClick={() => {
                            backToHome();
                            dispatch(setSelectedTestAgentDetails({ "agent_id": 0 }));
                        }} />
                    </div>
                    <div>{title ? title : selectedTestAgentDetails?.title}</div>
                </div>
            </div>
            {chats.length > 0 ?
                (<div className="px-3 mt-4">
                    <div
                        ref={bottomRef}
                        style={{
                            maxHeight: '60vh',
                            overflowY: 'auto',
                            scrollbarWidth: 'none',
                            msOverflowStyle: 'none',
                            backgroundColor: '#fff',
                            marginTop: '16px',
                        }}
                        className="custom-scroll-container"
                    >


                        {chats.map(({ id, sentByMe, msg, step, hideButton, fileName, error, flowDiagram, flowDiagramMsg, run_id = '', downloadFile = false, fileData = '', showUpdateButton = true, fileDownloadDetails = {}, fileXlsDownloadDetails = {} }) => (
                            <div key={id} style={{ marginBottom: '12px', marginTop: '10px' }}>

                                {sentByMe ? (

                                    <div className='chatHistory'>
                                        <div className='agent-messages' style={{ height: 'auto' }}>
                                            <div
                                                className="d-flex"
                                                style={{ justifyContent: 'flex-end' }}
                                            >
                                                <div
                                                    className='sender mb-3 position-relative'
                                                    style={{
                                                        maxWidth: '75%',
                                                        borderRadius: '13px',
                                                        padding: '10px 15px'
                                                    }}
                                                >
                                                    <>
                                                        {fileName ? (
                                                            <div>
                                                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                                    <img className="me-2" width={30} src={jiraLinkPng} alt="story-id" />
                                                                    <span>{fileName}</span>
                                                                </div>
                                                                <div style={{ display: 'flex', justifyContent: 'end', gap: '8px' }}>{msg}</div>
                                                            </div>
                                                        ) : (
                                                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                                <img className="me-2" width={30} src={jiraLinkPng} alt="story-id" />
                                                                <span>{msg}</span>
                                                            </div>
                                                        )}
                                                    </>
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                ) : (






                                    <div style={{ textAlign: 'left', padding: '10px 0' }}>

                                        {flowDiagram ? (
                                            <>
                                                <FlowChart nodeData={flowDiagramMsg} />

                                                {showUpdateButton && <Button
                                                    sx={{ margin: '1%' }}
                                                    variant="contained"
                                                    disabled={runningRunId === run_id}
                                                    onClick={() => handleCheckStatus(run_id)}
                                                >
                                                    {runningRunId === run_id ? (
                                                        <CircularProgress size={22} color="inherit" />
                                                    ) : (
                                                        'Check Status'
                                                    )}
                                                </Button>}

                                                {(fileDownloadDetails?.downloadFile || fileXlsDownloadDetails?.downloadFile) && (
                                                    <div
                                                        style={{
                                                            backgroundColor: 'rgba(252, 252, 254, 1)',
                                                            marginLeft: '1%',
                                                            marginTop: '2%',
                                                            padding: '12px',
                                                            display: 'flex',
                                                            flexDirection: 'column',
                                                            gap: '8px',
                                                        }}
                                                    >
                                                        {/* ✅ untouched constant text */}
                                                        <p>Analysis complete. Displaying your defect leakage summary below.</p>
                                                        <p>
                                                            Download your <b>Defect Leakage and Pattern Analysis Report</b> here
                                                        </p>

                                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                                            {fileDownloadDetails?.downloadFile && (
                                                                <span
                                                                    style={{
                                                                        display: 'inline-block',
                                                                        color: 'blue',
                                                                        cursor: 'pointer',
                                                                        textDecoration: 'underline',
                                                                        width: 'fit-content',
                                                                    }}
                                                                    onClick={() =>
                                                                        downloadFromBlob(
                                                                            fileDownloadDetails.fileData,
                                                                            fileDownloadDetails.msg
                                                                        )
                                                                    }
                                                                >
                                                                    {fileDownloadDetails.msg}
                                                                </span>
                                                            )}

                                                            {fileXlsDownloadDetails?.downloadFile && (
                                                                <span
                                                                    style={{
                                                                        display: 'inline-block',
                                                                        color: 'blue',
                                                                        cursor: 'pointer',
                                                                        textDecoration: 'underline',
                                                                        width: 'fit-content',
                                                                    }}
                                                                    onClick={() =>
                                                                        downloadFromBlob(
                                                                            fileXlsDownloadDetails.fileData,
                                                                            fileXlsDownloadDetails.msg
                                                                        )
                                                                    }
                                                                >
                                                                    {fileXlsDownloadDetails.msg}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                )}




                                            </>
                                        ) : (
                                            error ? <span className={error && "hardStopError"}>{msg}</span> :
                                                <div>
                                                    <p>Run Id : {msg?.run_id || 'Id Not Found'}</p>
                                                    <p> Status :   {msg?.status || 'Status Not Found'}</p>

                                                </div>
                                        )}
                                    </div>

                                )}

                            </div>
                        ))}


                        {loadingIntermediate && intermediateMsgs.length > 0 && (
                            <div className='intermediate-msgs receiver p-2 mb-3 intermediate-msg' style={{ backgroundColor: 'rgba(252, 252, 254, 1)' }}>
                                <p>Thanks, User! I've received the file</p>
                                {intermediateMsgs.slice(0, intermediateIndex + 1).map((msg, idx) => (
                                    <div key={idx} className='mt-1'>

                                        {msg}
                                        {idx === intermediateIndex ? <AnimatedDots interval={500} /> : <span>...</span>}
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>)
                :
                (
                    <LandingPage steps={landingPageSteps} headline={title ? title : 'Defect Leakage Analysis Agent'} desc={desc ? desc : 'AI-driven analysis to identify escaped defects and missed test coverage.'} />
                    // <div style={{
                    //     position: 'fixed', bottom: '166px', left: '40%', zIndex: '9999',
                    //     pointerEvents: 'auto'
                    // }}>
                    //     <div className='landingMessage title text-center mt-4'>
                    //         Hi <b>User</b>, Upload your defect file or connect to JIRA <br />to begin Defect Leakage Analysis
                    //         <div className='actions' style={{ marginTop: '4%' }}>
                    //             <Button
                    //                 className='me-4'
                    //                 type="submit"
                    //                 variant="contained"
                    //                 sx={{
                    //                     borderRadius: '50px !important',
                    //                     cursor: 'pointer'
                    //                 }}
                    //                 onClick={handlePaste}
                    //             >
                    //                 <ReactSVG className='button me-2' src={copy} />
                    //                 Paste JIRA Link
                    //             </Button>



                    //             <Button
                    //                 variant="outlined"
                    //                 onClick={handleUploadClick}
                    //                 sx={{
                    //                     borderRadius: "50px !important",
                    //                     cursor: "pointer"
                    //                 }}
                    //             >
                    //                 <ReactSVG className="button me-2" src={upload} />
                    //                 Upload Document
                    //             </Button>

                    //         </div>
                    //     </div>
                    // </div>
                )
            }


            <div className='chat-box' style={{ position: "relative", minHeight: "100vh", paddingBottom: "120px", maxWidth: '100vw' }}>

                <div className='chat-box-impact-analyzer' style={{ marginLeft: '7%', marginRight: '7%' }}>
                    <div className='pt-2 pb-4 bg-white'>
                        {errorValidation && <span style={{ color: '#EF6B6B', marginLeft: '1%' }}>{errorValidation}</span>}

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
                                {fileName.trim() && (
                                    <Box
                                        sx={{
                                            padding: "10px",
                                            border: "1px solid #ccc",
                                            borderRadius: "8px",
                                            marginBottom: "10px",
                                            display: "flex",
                                            alignItems: "center",
                                            gap: "10px",
                                            backgroundColor: "#f9f9f9",
                                            width: "fit-content",
                                        }}
                                    >
                                        <InsertDriveFileIcon />
                                        <div>{fileName}</div>

                                        <CloseIcon
                                            className="cursor-pointer"
                                            fontSize="small"
                                            onClick={() => {
                                                setFileName("");
                                                setFileData()
                                            }}
                                        />
                                    </Box>
                                )}
                                <TextField
                                    disabled={msgLoading}
                                    variant="standard"
                                    placeholder="Paste Defect IDs or upload defect data…"
                                    fullWidth
                                    multiline
                                    maxRows={4}
                                    value={inputVal}
                                    onChange={(e) => {
                                        setInputVal(e.target.value)

                                    }}
                                    onKeyDown={handleKeyDown}
                                    InputProps={{
                                        disableUnderline: true,
                                    }}
                                    sx={{ marginBottom: '15px' }}
                                />

                                <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                                    <div className='d-flex gap-2 align-items-center'>
                                        <img className='toolsIcon cursor-pointer me-2' src={add} onClick={handleUploadClick} />
                                        <img className='toolsIcon cursor-pointer me-2' src={tools} /> Tools
                                    </div>
                                    <div className='d-flex gap-2 align-items-center'>
                                        <img className='toolsIcon cursor-pointer me-2' src={pencil} />
                                        {msgLoading
                                            ? <StopCircleIcon className='cursor-pointer' sx={{ fontSize: 24 }} onClick={() => console.log("Need to start abort")} />
                                            : <img className='toolsIcon cursor-pointer' src={send} onClick={sortCall} />}
                                    </div>
                                </Box>
                            </Box>
                        </div>
                    </div>
                </div>


            </div>
        </>
    );
}
