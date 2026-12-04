import React, { useRef, useEffect, useState } from 'react';

import { TextField, Box, Menu, MenuItem, Tooltip } from '@mui/material';
import DoneIcon from '@mui/icons-material/Done';
import CloseIcon from '@mui/icons-material/Close';
import InsertDriveFileIcon from '@mui/icons-material/InsertDriveFile';
import StopCircleIcon from '@mui/icons-material/StopCircle';

import add from '../../assets/add.svg';
import chat from '../../assets/chat-gradient.svg';
import promptIcon from '../../assets/prompt-gradient.svg';
import testAgent from '../../assets/test agent-gradient.svg';
import QE from '../../assets/QE-gradient.svg';
import tools from '../../assets/tools.svg';
import pencil from '../../assets/pencil.svg';
import send from '../../assets/arrow-up-gradient.svg';
import edit from '../../assets/edit.svg';
import dots from '../../assets/dots.svg';
import copy from '../../assets/copy.svg';
import knowledge from '../../assets/knowledge.svg';
import thumbsupdown from '../../assets/thumbsupdown.svg';
import { Typography } from '@mui/material';

import '../../css/chat.css';
import CircularProgress from '@mui/material/CircularProgress';

import { ReactSVG } from 'react-svg'
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeSanitize from 'rehype-sanitize';
import { useNavigate } from 'react-router-dom';

import { useSelector, useDispatch } from 'react-redux';
import { setPromptDetails, setSessionPrompt, clearSessionPrompt } from './chatAiSlice';
import { storeReactions } from './ChatService';
import { recentChat } from '../../common/mitt';
import ToolsMenu from './ChatPopMenu/ToolsMenu';

import { setIsCreateModalOpen } from '../Prompt Library/promptsLibrarySlice';
import SavePromptModal from '../Prompt Library/Popup Modal/SavePromptModal';
import saveChatPrompt from '../../assets/saveChatPrompt.svg'
import copyChat from '../../assets/copyChat.svg'
import FeedbackModal from './ChatPopMenu/Feedback';
import { evaluateResponse } from './ChatService';
import RagEvalScoreRow from './RagEvalScoreRow';
import { showAlert } from '../../common/AlertMessage';
import AgenticWorkflow from '../../assets/navbarIcon/Agentic Workflow.svg'
import KnowledgeFabric from '../../assets/navbarIcon/Knowledge Fabric.svg'
import AllFilesUploadModal from '../../common/fileUploadModal';

export default function ChatComp({ parentWidth, totalLayout, chatHistory, sessionId, onSessionUpdate }) {
  const BASE_STREAM_URL = import.meta.env.VITE_STREAM_API_URL;
  const BASE_URL = import.meta.env.VITE_API_URL
  const BASE_STREAM_URL_V2 = import.meta.env.VITE_STREAM_V2_API_BASE_URL;
  const navigate = useNavigate();
  const [prompt, setPrompt] = useState('');
  const inputRef = useRef(null);
  const [inputHeight, setInputHeight] = useState(0);
  const [chats, setChats] = useState([]);
  const [loading, setLoading] = useState(false);
  const currentSessionRef = useRef(sessionId);

  const [editIndex, setEditingIndex] = useState(null);
  const [editedText, setEditedText] = useState('');
  const [session_id, setsession_id] = useState(null);
  const [copied, setCopied] = useState(false);
  const fileInputRef = useRef(null);
  const [uploadedFile, setUploadedFile] = useState([]);
  const dispatch = useDispatch();
  const bottomRef = useRef(null)
  const [userName, setUserName] = useState('');
  const test = useSelector((state) => state.chatAiDetails);
  const [openFeedbackModal, setFeedbackModal] = useState({});

  const didRunFirst = useRef(false);

  const [handleMenuAnchorEl, setHandleMenuAnchorEl] = useState(null)
  const [savePromptIndex, setSavePromptIndex] = useState(0)

  const { isCreateModalOpen, } = useSelector((state) => state.promptsManager);
  const { open, visibility, title, testingPhase, testingType, persona, desc, tags, heading, status, promptId } = isCreateModalOpen
  const abortControllerRef = useRef(null);
  const [evaluatingChatId, setEvaluatingChatId] = useState(null);
  const [openFileUpload, setOpenFileUpload] = useState(false);


  const cardConfig = [
    // {
    //   icon: chat,
    //   route: "/chatUI",
    //   heading: "Chat",
    //   intro: "Talk tests. Get answers instantly",
    //   description: "Suggest edge cases for Internal Funds transfer",
    // },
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
      description: "Browse and reuse curated, banking-specific prompts designed for various software testing activities.",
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

  const allowedPaths = JSON.parse(sessionStorage.getItem("userMenus") || "[]")
    .map(m => m.path);

  const filteredCards = cardConfig.filter(card =>
    allowedPaths.includes(card.route)
  );



  useEffect(() => {
    // if (didRunFirst.current) return;
    if (test.startPrompt) {
      setPrompt(test.promptValue);
      dispatch(setPromptDetails({ startPrompt: false, promptValue: '' }));
    }
    didRunFirst.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [test.startPrompt]);

  useEffect(() => {
    console.log(chats)
    if (bottomRef.current) {
      bottomRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chats.length]);

  useEffect(() => {
    if (inputRef.current) {
      const height = inputRef.current.offsetHeight;
      setInputHeight(height + 50);
    }
  }, []);

  useEffect(() => {
    if (chatHistory) {
      setPrompt(test.sessionPrompts[sessionId] ? test.sessionPrompts[sessionId] : test.promptValue);
      setUserName(localStorage.getItem('userFName') + ' ' + localStorage.getItem('userLName'));
      const transformedMessages = chatHistory.flatMap(chat =>
        [
          {
            id: chat.id,
            sentByMe: true,
            msg: chat.prompt,
            showLable: false,
            generateResponse: false,
            reaction_score: 0,
            file: chat.file_name != null ? [{ 'name': chat.file_name }] : []
          },
          {
            id: chat.id,
            sentByMe: false,
            msg: chat.response,
            showLable: true,
            generateResponse: false,
            reaction_score: chat.reaction_score
          }
        ]
      );
      setChats(transformedMessages)
    }
  }, [chatHistory]);

  useEffect(() => {
    if (sessionId) {
      currentSessionRef.current = sessionId;
      setsession_id(sessionId);
    } else {
      currentSessionRef.current = '';
      setsession_id(null);
    }
  }, [sessionId]);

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


  const handleMenu = (event, index) => {
    setSavePromptIndex(index)
    setHandleMenuAnchorEl(event.currentTarget);

  }

  const handleMenuClose = () => {
    setHandleMenuAnchorEl(null)
  }

  const savePrompt = () => {
    const desc = chats[savePromptIndex].msg
    setHandleMenuAnchorEl(null)
    openSaveModal(desc)


  }

  const openSaveModal = (desc) => dispatch(setIsCreateModalOpen({
    open: true,
    visibility: "",
    title: "",
    testingType: "",
    testingPhase: "",
    persona: "",
    desc: desc,
    tags: [],
    heading: 'Save to My prompts',
    status: '',
    promptId: ''
  }));



  // const handleFileChange = async (e) => {
  //   const files = Array.from(e.target.files);
  //   const allowedExtensions = ['pdf', 'doc', 'docx', 'csv', 'pptx'];

  //   const filteredFiles = files.filter(file => {
  //     const ext = file.name.split('.').pop().toLowerCase();
  //     return allowedExtensions.includes(ext);
  //   });

  //   if (filteredFiles.length > 0) {
  //     setUploadedFile(prevFiles => {
  //       const allFiles = [...prevFiles, ...filteredFiles];
  //       const uniqueFiles = allFiles.filter(
  //         (file, index, self) =>
  //           index === self.findIndex(f => f.name === file.name && f.size === file.size)
  //       );
  //       return uniqueFiles;
  //     });
  //   }
  // };

  const handleFileChange = async (e) => {
    setOpenFileUpload(false);
    const files = Array.from(e);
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



  const submit = (e) => {
    const height = inputRef.current.offsetHeight;
    setInputHeight(height + 50);
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submitPrompt(e.target.value);
    }

  };

  const [promptList, setPromptList] = useState([]);

  const fetchPrompts = async () => {
    try {
      const token = localStorage.getItem("rememberMe") === "true" ? localStorage.getItem("authToken") : sessionStorage.getItem("authToken");;


      const response = await fetch(`${BASE_URL}/prompts`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      const data = await response.json();
      setPromptList(data);
    } catch (error) {
      console.error('Failed to fetch prompts:', error);
    }
  };

  const handlePromptClick = (desc) => {
    setPrompt(desc);
    setPromptList([]);
  };

  function submitPrompt(value) {
    const lockedSessionId = sessionId;
    abortControllerRef.current = new AbortController();
    if ((value.trim() || uploadedFile.length != 0) && !loading) {
      let obj = {
        'id': '',
        'sentByMe': true,
        'msg': value.trim(),
        'showLable': false,
        'file': uploadedFile && uploadedFile.length > 0
          ? uploadedFile.map(file => ({
            name: file.name,
            url: URL.createObjectURL(file),
            type: file.type
          }))
          : [],
        'generateResponse': false,
        'reaction_score': 0
      }
      setChats([...chats, obj])
      setPrompt('')
      dispatch(clearSessionPrompt(sessionId));
      setUploadedFile([])
      if (fileInputRef.current) {
        fileInputRef.current.value = null;
      }
      setLoading(true);
      setChats((prev) => [...prev, { id: '', sentByMe: false, msg: '', showLable: false, generateResponse: true, reaction_score: 0 }]);
      const formData = new FormData();
      formData.append('prompt', value);
      formData.append('session_id', sessionId);
      if (uploadedFile.length != 0) {
        uploadedFile.map(file => (
          formData.append('files', file)
        ))

      }
      const token =
        localStorage.getItem("rememberMe") === "true" ? localStorage.getItem("authToken") : sessionStorage.getItem("authToken");;


      fetch(`${BASE_STREAM_URL_V2}/knowledge/live-response-stream`, {
        method: 'POST',
        body: formData,
        headers: {
          'Authorization': `Bearer ${token}`
        },
        signal: abortControllerRef.current.signal
      }).then(async (res) => {
        if (!res.ok) {
          const errorData = await res.json().catch(() => null);
          let obj = {
            'id': '',
            'sentByMe': false,
            'msg': '',
            'showLable': false,
            'file': [],
            'error': true,
            'errorMsg': errorData?.message || res.statusText,
            'generateResponse': false
          }
          setChats([...chats, obj])
          setLoading(false)
        } else {
          const reader = res.body.getReader();
          const decoder = new TextDecoder('utf-8');
          let buffer = '';


          return reader.read().then(function process({ done, value }) {
            if (done) return;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split('\n');
            buffer = lines.pop();
            lines.forEach((line) => {
              const cleanLine = line.startsWith('data: ') ? line.slice(6).trim() : line.trim();
              if (!cleanLine) return;
              try {
                const msg = JSON.parse(cleanLine);
                if (session_id == null || session_id == undefined) {
                  if (msg.status == 'session_title') {
                    onSessionUpdate({ "id": msg.session_id, "title": msg.title });
                    setsession_id(sessionId);
                  }
                }
                if (msg.token) {
                  if (lockedSessionId && currentSessionRef.current !== lockedSessionId) {
                    return;
                  }
                  setChats((prevChats) => {
                    const updated = [...prevChats];
                    const last = updated[updated.length - 1];
                    updated[updated.length - 1] = {
                      ...last,
                      msg: last?.msg + msg?.token,
                      generateResponse: false
                    };
                    return updated;
                  });
                }
                if (msg.status == 'user_message_created') {
                  setChats((prevChats) => {
                    const updated = [...prevChats];
                    const last = updated[updated.length - 1];
                    updated[updated.length - 1] = {
                      ...last,
                      id: msg.chat_id
                    };
                    return updated;
                  });
                }
                if (msg.done) {
                  if (session_id == null || session_id == undefined) {
                    recentChat.emit('recentChat', true)
                  } else {
                    recentChat.emit('recentChat', false)
                  }
                  setChats((prevChats) => {
                    const updated = [...prevChats];
                    const last = updated[updated.length - 1];
                    updated[updated.length - 1] = {
                      ...last,
                      showLable: true
                    };
                    setLoading(false);
                    return updated;
                  });
                }
                if (msg.type === 'error') {
                  console.error('Stream error:', msg.message);
                }
                if (msg.exp == 'token expired') {
                  alert(msg.exp)
                }
                if (msg.message == 'API rate limit exceeded') {
                  alert(msg.message)
                }
              } catch (err) {
                console.warn('Failed to parse line:', err);
              }
            });
            return reader.read().then(process);
          });
        }
      })
        .catch((err) => {
          if (!err.status) {
            let obj = {
              'id': '',
              'sentByMe': false,
              'msg': '',
              'showLable': false,
              'file': [],
              'error': true,
              'errorMsg': 'Failed to fetch Response',
              'generateResponse': false
            }
            setChats([...chats, obj])
            setLoading(false)
          }
        });
    }
  }

  const cancelChatStream = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
      setLoading(false);
      chats.map(e => e.generateResponse = false)
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    const data = e.dataTransfer.getData('text/plain');
    dispatch(setPromptDetails({ startPrompt: true, promptValue: data }));


  };

  const handleDragOver = (e) => {
    e.preventDefault();
  };

  const handleReactions = (id, action, index, comment, reason) => {
    let obj = {
      "id": id,
      "reaction": action,
      "feedback": reason,
      "comment": comment
    }
    storeReactions(obj)
      .then(() => {
        setChats(prevChats => {
          const updatedChats = [...prevChats]; // clone the array
          updatedChats[index] = {
            ...updatedChats[index], // clone the object
            reaction_score: action // update the property
          };
          return updatedChats;
        });
      })
      .catch((err) => {
        console.error('Error fetching users:', err);
      });
  }

  const handleThumbsdown = (id, action, index) => {
    setFeedbackModal({
      open: true,
      id,
      action,
      index
    })
  }

  const handleFeedbackClose = (feedback) => {
    setFeedbackModal(prev => ({ ...prev, open: false }));
    if (feedback) {
      let obj = {
        id: openFeedbackModal.id,
        action: openFeedbackModal.action,
        index: openFeedbackModal.index,
        ...feedback
      }
      handleReactions(obj.id, obj.action, obj.index, obj.comment, obj.reason)
    }
  };


  // const handleEvaluateClick = async (context, query, response, chatId) => {
  //   try {
  //     const result = await evaluateResponse({
  //       chatId
  //     });
  //     updateEvalData(chatId, result);
  //     console.log('Evaluation result:', result);
  //   } catch (err) {
  //     console.error('Evaluation failed:', err);
  //   }
  // };

  const handleEvaluateClick = async (chatId) => {
    try {
      setEvaluatingChatId(chatId);

      const result = await evaluateResponse({
        chatId
      });

      updateEvalData(chatId, result);
      console.log('Evaluation result:', result);
      showAlert("Eval Succeeded", 'success')
    } catch (err) {
      console.error('Evaluation failed:', err);
      showAlert("Eval Failed", 'error')

    } finally {
      setEvaluatingChatId(null);
    }
  };


  const updateEvalData = (chatId, evalData) => {
    setChats(prev =>
      prev.map(chat =>
        chat.id === chatId && chat.sentByMe === false
          ? { ...chat, evalData }
          : chat
      )
    );
  };


  return (
    <div className='chatComponent'>
      {chats.length == 0 ?
        (
          // placeholders
          <div style={{
            height: `calc(100vh - ${inputHeight}px - 120px)`,
            placeContent: 'center'
          }}>
            <div className='title mb-2 mt-4' style={totalLayout > 1 ? { fontSize: '18px', marginLeft: '6%' } : { marginLeft: '6%' }}>Hi <b>{userName}</b>, where should we begin?</div>
            <div className='introduction mt-4'
              style={totalLayout > 1 ? { paddingBottom: inputHeight + 'px' } : {}}>
              <div className='d-flex flex-wrap'>


                {filteredCards.map((card, index) => (
                  <Tooltip
                    key={index}
                    title={card.description}
                    arrow
                    placement="bottom"
                    componentsProps={{
                      tooltip: {
                        sx: {
                          fontSize: 11,
                          lineHeight: 1.4,
                          maxWidth: 280,
                        },
                      },
                    }}
                    PopperProps={{
                      modifiers: [
                        {
                          name: 'offset',
                          options: {
                            offset: [0, -12],
                          },
                        },
                      ],
                    }}
                  >
                    <div className={`${totalLayout === 1 ? 'col-4' : 'col-12'}`} style={{ marginTop: '5%' }}>
                      <div
                        className="cardSegment"
                        style={{ cursor: 'pointer', paddingBottom: 0 }}
                        onClick={() => navigate(card.route)}
                      >
                        <div className="text-center">
                          <img
                            className="placeholderIcons"
                            src={card.icon}
                            alt={card.heading}
                          />
                        </div>

                        <div className="sub-title text-center" style={{ paddingBottom: 0 }}>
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
        ) : (
          //  chat history
          <div className='chatHistory pt-4'
            style={{
              paddingBottom: inputHeight + 'px',
            }}>
            <div className='messages'>

              {chats.map((chat, index) =>
                chat.sentByMe ? (
                  <div className='d-flex justify-content-end' key={index}>
                    <div className='sender px-3 py-2 mb-3 position-relative'>
                      {editIndex === index ? (
                        <div>
                          <TextField
                            variant="standard"
                            fullWidth
                            value={editedText}
                            multiline
                            autoFocus='true'
                            maxRows={4}
                            onChange={(e) => setEditedText(e.target.value)}
                            sx={{
                              minWidth: 500,
                              width: '100%',
                              '& .MuiOutlinedInput-root': {
                                '& fieldset': {
                                  borderColor: '#1976d2', // default border
                                },
                                '&:hover fieldset': {
                                  borderColor: '#1565c0', // on hover
                                },
                                '&.Mui-focused fieldset': {
                                  borderColor: '#0d47a1', // on focus
                                },
                              },
                            }}
                          />
                          <div className='d-flex justify-content-end mt-2'>
                            <DoneIcon className='cursor-pointer me-3' sx={{ fontSize: 16 }} onClick={() => { setEditingIndex(null) }} />
                            <CloseIcon className='cursor-pointer' sx={{ fontSize: 16 }} onClick={() => { setEditingIndex(null) }} />
                          </div>
                        </div>

                      ) : (
                        <div className="markdown">
                          {chat.file && chat.file.length > 0 && chat.file.map((file) => (
                            <Box
                              className='me-5'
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
                          ))}

                          <div className='d-flex justify-content-end'>
                            <div className='pe-4'>{chat.msg}</div>
                            <div className='d-flex align-items-end'>
                              <ReactSVG className='cursor-pointer pe-3' src={edit}
                                onClick={() => {
                                  setEditingIndex(index);
                                  setEditedText(chat.msg);
                                }}
                              />
                              <ReactSVG className='cursor-pointer' src={dots} onClick={(e) => {
                                handleMenu(e, index)


                              }} />
                              <Menu
                                id="long-menu"
                                anchorEl={handleMenuAnchorEl}
                                open={Boolean(handleMenuAnchorEl)}
                                onClose={handleMenuClose}
                                PaperProps={{
                                  style: {
                                    maxHeight: 162,
                                    width: "165px",
                                    padding: '0',
                                    borderRadius: '10px'
                                  },
                                }}
                              >
                                <MenuItem
                                  onClick={savePrompt}>
                                  <img
                                    src={saveChatPrompt}
                                    height={12}
                                    width={14}
                                    alt="icon"
                                    style={{ marginRight: '3%' }}
                                  />
                                  <div>
                                    Save to My Prompts
                                  </div>
                                </MenuItem>

                                <MenuItem
                                >
                                  <img
                                    src={copyChat}
                                    height={12}
                                    width={14}
                                    alt="icon"
                                    style={{ marginRight: '3%' }}
                                  />
                                  <div>
                                    Copy
                                  </div>
                                </MenuItem>

                              </Menu>
                            </div>
                          </div>
                        </div>
                      )}


                    </div>
                  </div>
                ) : (
                  <div className='receiver p-2 mb-3' key={index}>
                    {chat.generateResponse && (
                      <div className='d-flex align-items-center'><CircularProgress className='me-2' size={18} />Thinking </div>)
                    }
                    {!chat.generateResponse && (chat.msg == '' || chat.msg == undefined || chat.msg == null) ? (
                      <div>
                        {chat.error ? (
                          <div className='hardStopError'>
                            {chat.errorMsg}
                          </div>
                        ) : (
                          <div className='hardStopError'>
                            Not able to generate a response. Send a new prompt or start a new chat.
                          </div>
                        )}

                      </div>

                    ) : (
                      <>
                        <div className="markdown">
                          <ReactMarkdown
                            remarkPlugins={[remarkGfm]}
                            rehypePlugins={[rehypeSanitize]}>
                            {chat.msg}
                          </ReactMarkdown>
                        </div>
                        {
                          chat.showLable && <div className='d-flex justify-content-end mt-2' >
                            <ReactSVG
                              className={`cursor-pointer pe-3 action ${chat.reaction_score === 1 ? 'active' : ''}`}
                              src={thumbsupdown}
                              onClick={() => { chat.reaction_score !== 1 ? handleReactions(chat.id, 1, index, '', '') : '' }}
                            />
                            <ReactSVG
                              className={`cursor-pointer ps-3 action dislike ${chat.reaction_score === -1 ? 'active' : ''}`}
                              src={thumbsupdown}
                              onClick={() => { chat.reaction_score !== -1 ? handleThumbsdown(chat.id, -1, index) : '' }}
                            />
                            {copied ? (
                              <DoneIcon className='copy' sx={{ fontSize: 16 }} />
                            ) : (
                              <ReactSVG className='cursor-pointer copy' src={copy} style={{ marginTop: '-1px' }}
                                onClick={() => { handleCopy(chat.msg) }} />
                            )}




                            <Tooltip
                              arrow
                              placement="right"
                              disableHoverListener={!chat.evalData}
                              componentsProps={{
                                tooltip: {
                                  sx: {
                                    backgroundColor: 'transparent',
                                    p: 0,
                                  },
                                },
                              }}
                              title={
                                chat.evalData ? (
                                  <RagEvalScoreRow evalData={chat.evalData} />
                                ) : ''
                              }
                            >
                              <Typography
                                fontWeight={600}
                                sx={{
                                  margin: '1px',
                                  ml: 1,
                                  width: 18,
                                  height: 18,
                                  borderRadius: '50%',
                                  border: `1.5px solid ${evaluatingChatId === chat.id
                                    ? '#fff'
                                    : chat.evalData
                                      ? '#4CAF50'
                                      : '#000'
                                    }`,
                                  color:
                                    evaluatingChatId === chat.id
                                      ? '#fff'
                                      : chat.evalData
                                        ? '#4CAF50'
                                        : '#000',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  cursor: evaluatingChatId === chat.id ? 'default' : 'pointer',
                                  fontSize: 12,
                                  '&:hover': {
                                    backgroundColor:
                                      evaluatingChatId === chat.id
                                        ? 'transparent'
                                        : chat.evalData
                                          ? 'rgba(76, 175, 80, 0.15)'
                                          : 'rgba(143, 138, 125, 0.15)',
                                  },
                                }}
                                onClick={() =>
                                  evaluatingChatId !== chat.id && !chat.evalData &&
                                  handleEvaluateClick(

                                    chat.id
                                  )
                                }
                              >
                                {evaluatingChatId === chat.id ? (
                                  <CircularProgress size={12} thickness={5} />
                                ) : (
                                  'E'
                                )}
                              </Typography>
                            </Tooltip>




                          </div>}
                      </>
                    )}

                  </div>
                )
              )}
            </div>
            <div ref={bottomRef} />
          </div>
        )
      }

      {/* Ask Anything */}
      <div className='chat-box mt-2' style={totalLayout == 1 ? { maxWidth: '900px' } : { maxWidth: `${parentWidth}px` }}>
        <div>
          <div className='pt-2 pb-4 bg-white d-flex justify-content-center'>
            <div className='gradientBorder' style={{ width: '80%' }}>
              <Box
                ref={inputRef}
                sx={{
                  borderRadius: '20px',
                  width: '100%',
                  backgroundColor: '#fff',
                  padding: '15px 10px'
                }}
              >
                <div className='d-flex' style={{ gap: '10px' }}>
                  {uploadedFile.length > 0 && uploadedFile.map((file, index) => (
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
                        {/* <InsertDriveFileIcon /> */}
                        {uploadedFile.length < 8 && <InsertDriveFileIcon fontSize="small" />}
                        <div
                          style={{
                            flex: 1,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}>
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



                {promptList.length > 0 && (
                  <Box sx={{ mb: 2, p: 2, border: '1px solid #ccc', borderRadius: '10px', backgroundColor: '#f9f9f9' }}>
                    <Typography variant="subtitle1" sx={{ mb: 1 }}>Prompt Suggestions:</Typography>
                    <ul style={{ paddingLeft: '20px' }}>
                      {promptList.map((item, index) => (
                        <li
                          key={index}
                          style={{ marginBottom: '8px', cursor: 'pointer', color: '#214E8F' }}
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
                    dispatch(setSessionPrompt({ sessionId: sessionId, value: value }));
                    if (value.trim() === '//') {
                      fetchPrompts();
                    } else {
                      setPromptList([]); // Clear prompt list if not //
                    }
                  }}

                  onKeyDown={submit}
                  InputProps={{
                    disableUnderline: true,
                  }}
                  sx={{ marginBottom: '15px' }}
                />
                <Box sx={{ display: 'flex', alignItems: 'justify', justifyContent: 'space-between' }}>
                  <div className='d-flex gap-2'>
                    <img className='toolsIcon cursor-pointer me-2' src={add} onClick={handleFileClick} />


                    <ToolsMenu tools={tools} closeModal={test.startPrompt} />

                    <input
                      type="file"
                      multiple
                      ref={fileInputRef}
                      style={{ display: 'none' }}
                      onChange={handleFileChange}


                    />
                  </div>
                  <div className='d-flex gap-2'>
                    <img className='toolsIcon cursor-pointer me-2' src={pencil} />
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

      <SavePromptModal open={open} onClose={setIsCreateModalOpen}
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

      <FeedbackModal open={openFeedbackModal.open} handleClose={handleFeedbackClose} />

      <AllFilesUploadModal
        open={openFileUpload}
        onConfirm={handleFileChange}
        onClose={() => setOpenFileUpload(false)}
      />

    </div >
  )
}
