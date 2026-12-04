import React, { useState } from 'react';
import { ReactSVG } from 'react-svg';
import dots from '../assets/dots.svg';
import { Menu, MenuItem, Button } from '@mui/material';
import rename from '../assets/rename.svg';
import Delete from '../assets/delete.svg';
import AddToSpace from '../assets/add to space.svg';
import './sidebar.css'
import ShowCardModal from '../components/Prompt Library/Popup Modal/ShowCardModal'
import { useNavigate } from 'react-router-dom';
import OverflowTooltip from './OverflowToolTip';
import Pulse from '../../src/assets/pulse/Pulse.svg'
import Accordion from "@mui/material/Accordion";
import AccordionSummary from "@mui/material/AccordionSummary";
import AccordionDetails from "@mui/material/AccordionDetails";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import ChatBubbleOutlineIcon from '@mui/icons-material/ChatBubbleOutline';
import CreateNewFolderOutlinedIcon from '@mui/icons-material/CreateNewFolderOutlined';
import FolderOutlinedIcon from '@mui/icons-material/FolderOutlined';
import EllipsisText from './EllipsisText';
import CloseIcon from '@mui/icons-material/Close';
import { setCollapseDetails } from './sidebarSlice';
import { useSelector, useDispatch } from 'react-redux';


const Sidebar = ({
    actionMap,
    recentChats,
    spaceDetails,
    actionDetails,
    actionDetailsIconMap,
    handleSpaceClickAction,
    showSpaces = false,
    showContextMenu = false,
    deleteSpace,
    editSpace,
    SplitView,
    showChatHistory,
    moveToSpace,
    recentChatActions = false,
    compName = '',
    editRecentChat,
    deleteChat,
    activeComponent,
    removeFromSpace,
    domainChats,
    showDomainChats = false,
    searchActive = false,
    searchValue = '',
    onSearchChange = () => { },
    onSearchClose = () => { },
}) => {
    const [anchorEl, setAnchorEl] = useState(false);
    const [anchorE2, setAnchorE2] = useState(false);
    const [anchorE3, setAnchorE3] = useState(false);
    const [selectedSpace, setSelectedSpace] = useState(null);
    const [selectedChat, setSelectedChat] = useState(null);
    const [subMenuAnchorEl, setSubMenuAnchorEl] = useState(null);
    const [expandedSpace, setExpandedSpace] = useState(null);
    const [cardDetails, setCardDetails] = useState({
        openCard: false,
        title: '',
        desc: '',
    })
    const [activeSession, setActiveSession] = useState('');
    const { isCollapsed } = useSelector((state) => state.sidebar);

    // const [activeDomain, setActiveDomain] = useState(null);
    const selectedDomain = useSelector((state) => state.atlas.selectedDomain);

    const dispatch = useDispatch();

    const open = Boolean(anchorEl);
    const openChatContext = Boolean(anchorE2);
    const openSessionContext = Boolean(anchorE3);
    const navigate = useNavigate()

    const openShowModal = (data) => {
        setCardDetails({
            openCard: true,
            title: data.chat_name,
            desc: data.desc,
        })

    }

    const closeShowCardModal = () => {
        setCardDetails({
            openCard: false,
            title: '',
            desc: '',
        })

    }

    const handleClick = (event, space) => {
        setAnchorEl(event.currentTarget);
        setSelectedSpace(space);
    };

    const handleClose = () => {
        setAnchorEl(null);
        setSelectedSpace(null);
    };

    const handleChatHistory = (event, chat) => {
        setSelectedChat(chat);
        setAnchorE2(event.currentTarget);
    };

    const handleChatHistory1 = (event, chat) => {
        setSelectedChat(chat);
        setAnchorE3(event.currentTarget);
    };

    const closeChatContext = () => {
        setAnchorE2(null);
        setAnchorE3(null);
    };

    const handleSubMenuOpen = (event) => {
        setSubMenuAnchorEl(event.currentTarget);
    };

    const handleSubMenuClose = () => {
        setSubMenuAnchorEl(null);
        setAnchorE2(null);
    };

    const openAccordian = (spaceName) => {
        setExpandedSpace(prev => prev === spaceName ? null : spaceName);
    };

    const goToHome = () => {
        navigate('/chatDeepResearch', { state: { refreshKey: Date.now() } });
    }

    const DOMAIN_COLORS = [
        "#6366f1", // indigo
        "#22c55e", // green
        "#f59e0b", // amber
        "#ef4444", // red
        "#3b82f6", // blue
        "#a855f7", // purple
    ];



    return (
        <div
            className="sidebar bg-white border-end d-flex flex-column"
            style={{
                width: isCollapsed ? '60px' : '13vw',
                minHeight: '100vh',
                minWidth: isCollapsed ? '60px' : '150px',


                transition: 'opacity 0.2s ease',
                willChange: 'width',
                transform: 'translateZ(0)',

                opacity: isCollapsed ? 0.9 : 1,

                backgroundImage: `url('/src/assets/images/Side Nav Gradiant.png')`,
                backgroundPosition: 'center',
                backgroundRepeat: 'no-repeat',
                backgroundSize: 'cover',
            }}


        >
            <div
                className="d-flex align-items-center mb-4 ps-3 pt-2"
                style={{
                    justifyContent: isCollapsed ? 'center' : 'space-between'
                }}
            >

                <div style={{
                    opacity: isCollapsed ? 0 : 1,
                    width: isCollapsed ? 0 : 'auto',
                    overflow: 'hidden',
                    whiteSpace: 'nowrap',
                    pointerEvents: isCollapsed ? 'none' : 'auto',
                    transition: 'all 0.3s ease',
                }}>
                    <div onClick={goToHome} className="d-flex align-items-center">
                        <ReactSVG
                            src={Pulse}
                            beforeInjection={(svg) => {
                                svg.setAttribute('width', '100%');
                                svg.setAttribute('height', '45');
                            }}
                            className="me-2"
                        />
                    </div>
                </div>


                <div
                    style={{
                        cursor: 'pointer',
                        paddingRight: '10px',
                    }}
                    onClick={() => dispatch(setCollapseDetails())}
                >
                    ☰
                </div>
            </div>
            {actionDetails && actionDetails.length > 0 && (
                <div className="mb-4 ps-3" style={{ width: "100%" }}>
                    {actionDetails.map((details, index) => (
                        <div key={index} className="pt-2" style={{ fontSize: "0.85rem", width: "100%" }}>

                            {index === 0 ? (
                                <Button
                                    variant="contained"
                                    size="small"
                                    fullWidth
                                    sx={{
                                        textTransform: "none",
                                        fontSize: "0.85rem",

                                        width: "80%",
                                        marginRight: "6%",

                                        padding: "6px 8px",
                                        minWidth: "0",

                                        justifyContent: isCollapsed ? "center" : "flex-start",

                                        overflow: "hidden",
                                        whiteSpace: "nowrap",

                                        background: "linear-gradient(135deg, #6A3FB5, #9F7AEA)",
                                        boxShadow: "0px 3px 10px rgba(106,63,181,0.3)"
                                    }}
                                    {...(actionMap?.[details] ? { onClick: actionMap[details] } : {})}
                                >

                                    <div
                                        style={{
                                            display: "flex",
                                            alignItems: "center",
                                            gap: "6px",
                                            width: "100%"
                                        }}
                                    >
                                        <img
                                            src={actionDetailsIconMap[details]}
                                            width={14.25}
                                            height={13.5}
                                        />

                                        <div style={{
                                            opacity: isCollapsed ? 0 : 1,
                                            pointerEvents: isCollapsed ? 'none' : 'auto'
                                        }}>
                                            <EllipsisText text={details} />
                                        </div>
                                    </div>
                                </Button>
                            ) : details === 'Search Chat' && searchActive ? (
                                <div
                                    style={{
                                        width: "94%",
                                        marginRight: "6%",
                                        display: "flex",
                                        alignItems: "center",
                                        gap: "6px",
                                        padding: "2px 8px",
                                    }}
                                >
                                    <img
                                        src={actionDetailsIconMap[details]}
                                        width={14.25}
                                        height={13.5}
                                    />
                                    <input
                                        autoFocus
                                        value={searchValue}
                                        onChange={onSearchChange}
                                        placeholder="Search chats..."
                                        style={{
                                            flex: 1,
                                            minWidth: 0,
                                            border: 'none',
                                            outline: 'none',
                                            background: 'transparent',
                                            fontSize: "0.85rem",
                                            fontFamily: 'inherit',
                                            opacity: isCollapsed ? 0 : 1,
                                            pointerEvents: isCollapsed ? 'none' : 'auto'
                                        }}
                                    />
                                    <CloseIcon
                                        className="cursor-pointer"
                                        sx={{ fontSize: "0.975rem", flexShrink: 0 }}
                                        onClick={onSearchClose}
                                    />
                                </div>
                            ) : (
                                <div
                                    style={{
                                        cursor: "pointer",
                                        width: "94%",
                                        marginRight: "6%",
                                        display: "flex",
                                        alignItems: "center",
                                        gap: "6px",
                                        padding: "2px 8px",
                                    }}
                                    {...(actionMap?.[details] ? { onClick: actionMap[details] } : {})}
                                >
                                    <img
                                        src={actionDetailsIconMap[details]}
                                        width={14.25}
                                        height={13.5}
                                    />

                                    <div style={{
                                        opacity: isCollapsed ? 0 : 1,
                                        pointerEvents: isCollapsed ? 'none' : 'auto'
                                    }}>
                                        <EllipsisText text={details} />
                                    </div>
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            )}



            <div className="ps-2 flex-grow-1"
                style={{
                    overflowY: 'auto',
                    overflowX: 'hidden'
                }}>
                {showSpaces && (
                    <div style={{
                        opacity: isCollapsed ? 0 : 1,
                        pointerEvents: isCollapsed ? 'none' : 'auto'
                    }}>
                        <Accordion
                            disableGutters
                            elevation={0}
                            square
                            defaultExpanded
                            sx={{
                                background: "transparent",
                                "&:before": { display: "none" }
                            }}
                        >
                            <AccordionSummary
                                expandIcon={<ExpandMoreIcon sx={{ fontSize: "0.975rem" }} />}
                                sx={{
                                    height: "24px",
                                    minHeight: "24px",
                                    padding: "0 8px",

                                    "&.Mui-expanded": {
                                        minHeight: "24px"
                                    },

                                    "& .MuiAccordionSummary-content": {
                                        margin: "0",
                                        alignItems: "center"
                                    },

                                    "& .MuiAccordionSummary-content.Mui-expanded": {
                                        margin: "0"
                                    }
                                }}
                            >
                                <h6
                                    className="small m-0"
                                    style={{ color: "#444", fontWeight: 700, fontSize: "0.725rem" }}
                                >
                                    Spaces
                                </h6>
                            </AccordionSummary>

                            <AccordionDetails
                                sx={{
                                    padding: "0"
                                }}
                            >
                                <div>
                                    <div
                                        style={{
                                            border: '1px',

                                            height: '1px',
                                            width: '95%',
                                            background: 'linear-gradient(to right, rgb(29, 107, 195,0.3), rgb(131, 185, 255,0.3), rgb(255, 139, 213,0.3))',
                                        }}
                                    />
                                    <div className="mb-2 d-flex align-items-center cursor-pointer mt-3 ps-2" onClick={() => handleSpaceClickAction?.('New Space')}>

                                        {actionDetailsIconMap['New Space'] === 'chat' && <CreateNewFolderOutlinedIcon sx={{ fontSize: "0.975rem" }} />}
                                        <span style={{ fontWeight: 400, fontSize: "0.85rem", marginLeft: '2%' }}>New Space</span>
                                    </div>
                                    <div className='spaceSegments invisible-scrollbar mt-2'>
                                        {spaceDetails && spaceDetails.length !== 0 && (
                                            <div style={{ marginLeft: '4%' }}>
                                                {spaceDetails.map((space, index) => (
                                                    <div key={index}>
                                                        <div className="d-flex justify-content-between list-item-wrapper ps-2 chat-wrapper">
                                                            <div className="mb-2 d-flex cursor-pointer"
                                                                style={{
                                                                    flex: 1,
                                                                    minWidth: 0,
                                                                    alignItems: "center",
                                                                    gap: "3px"
                                                                }} onClick={() => { handleSpaceClickAction?.(space.space_name); openAccordian(space.space_name) }}>


                                                                {actionDetailsIconMap['Default'] === 'chat' && <FolderOutlinedIcon sx={{ fontSize: "0.975rem" }} />}
                                                                <div
                                                                    className="ps-1 "
                                                                    style={{
                                                                        flex: 1,
                                                                        minWidth: 0,
                                                                        display: "flex",
                                                                        alignItems: "center",
                                                                    }}
                                                                >
                                                                    <div style={{
                                                                        opacity: isCollapsed ? 0 : 1,
                                                                        pointerEvents: isCollapsed ? 'none' : 'auto'
                                                                    }}>
                                                                        <OverflowTooltip text={space.space_name} />
                                                                    </div>
                                                                </div>
                                                            </div>
                                                            <div className="icon-on-hover cursor-pointer">
                                                                <ReactSVG
                                                                    src={dots}
                                                                    id="basic-button"
                                                                    aria-controls={open ? 'basic-menu' : undefined}
                                                                    aria-haspopup="true"
                                                                    aria-expanded={open ? 'true' : undefined}
                                                                    onClick={(e) => handleClick(e, space)}
                                                                />
                                                            </div>
                                                        </div>
                                                        {expandedSpace === space.space_name && (
                                                            <div className="accordion-content py-0 cursor-pointer">
                                                                {space.sessions?.map((item, subIndex) => (
                                                                    <div
                                                                        key={subIndex}
                                                                        className={`d-flex align-items-center ps-2 chat-wrapper ${activeSession == item.id ? 'activeSession' : ''}`}
                                                                        style={{
                                                                            display: 'flex',
                                                                            alignItems: 'center',
                                                                            gap: '2px'
                                                                        }}
                                                                    >
                                                                        <div
                                                                            className="sub-item mb-1"
                                                                            onClick={() => {
                                                                                showChatHistory(item);
                                                                                setActiveSession(item.id);
                                                                            }}
                                                                            style={{
                                                                                flex: 1,
                                                                                minWidth: 0,
                                                                                overflow: 'hidden',
                                                                                display: 'flex',
                                                                                alignItems: 'center',
                                                                                gap: '6px'
                                                                            }}
                                                                        >
                                                                            <ChatBubbleOutlineIcon sx={{ fontSize: "0.975rem", flexShrink: 0 }} />
                                                                            <div
                                                                                style={{
                                                                                    opacity: isCollapsed ? 0 : 1,
                                                                                    pointerEvents: isCollapsed ? 'none' : 'auto',
                                                                                    overflow: 'hidden',
                                                                                    textOverflow: 'ellipsis',
                                                                                    whiteSpace: 'nowrap'
                                                                                }}
                                                                            >
                                                                                <OverflowTooltip text={item.chat_name} />
                                                                            </div>
                                                                        </div>
                                                                        <div
                                                                            className="cursor-pointer"
                                                                            style={{
                                                                                flexShrink: 0,
                                                                                display: 'flex',
                                                                                alignItems: 'center',
                                                                                justifyContent: 'center',
                                                                                padding: '5px',
                                                                            }}
                                                                        >
                                                                            <ReactSVG
                                                                                src={dots}
                                                                                id="basic-button"
                                                                                aria-controls={openSessionContext ? 'basic-menu' : undefined}
                                                                                aria-haspopup="true"
                                                                                aria-expanded={openSessionContext ? 'true' : undefined}
                                                                                onClick={(e) => handleChatHistory1(e, item)}
                                                                            />
                                                                        </div>
                                                                    </div>
                                                                ))}
                                                            </div>
                                                        )}
                                                        <Menu
                                                            id="basic-menu"
                                                            anchorEl={anchorE3}
                                                            open={openSessionContext}
                                                            onClose={closeChatContext}
                                                            PaperProps={{
                                                                sx: {
                                                                    boxShadow: 'none',
                                                                    borderRadius: '10px'
                                                                },
                                                                className: 'border',
                                                            }}
                                                            anchorOrigin={{
                                                                vertical: 'bottom',
                                                                horizontal: 'right',
                                                            }}
                                                            transformOrigin={{
                                                                vertical: 'top',
                                                                horizontal: 'left',
                                                            }}
                                                        >
                                                            <MenuItem className="contextMenu" onClick={() => { SplitView(selectedChat); closeChatContext(); }}>
                                                                <ReactSVG src={SplitView} className="me-3" />Open in Split View
                                                            </MenuItem>
                                                            <MenuItem className="contextMenu" onClick={() => { editRecentChat(selectedChat); closeChatContext() }}>
                                                                <ReactSVG src={rename} className="me-3" />Rename
                                                            </MenuItem>
                                                            <MenuItem className="contextMenu" onClick={() => { removeFromSpace(selectedChat); closeChatContext() }}>
                                                                <ReactSVG src={AddToSpace} className="me-3" />Remove from Space
                                                            </MenuItem>
                                                            <div className="border mx-3"></div>
                                                            <MenuItem onClick={() => { deleteChat(selectedChat, 'chat'); closeChatContext() }}>
                                                                <ReactSVG src={Delete} className="me-3" />Delete
                                                            </MenuItem>
                                                        </Menu>

                                                        <Menu
                                                            id="basic-menu"
                                                            anchorEl={anchorEl}
                                                            open={open}
                                                            onClose={handleClose}
                                                            PaperProps={{
                                                                sx: {
                                                                    boxShadow: 'none',
                                                                    borderRadius: '10px'
                                                                },
                                                                className: 'border',
                                                            }}
                                                            anchorOrigin={{
                                                                vertical: 'bottom',
                                                                horizontal: 'right',
                                                            }}
                                                            transformOrigin={{
                                                                vertical: 'top',
                                                                horizontal: 'left',
                                                            }}
                                                        >
                                                            <MenuItem className="contextMenu" onClick={() => { editSpace(selectedSpace); handleClose(); }}>
                                                                <ReactSVG src={rename} className="me-3" />Rename
                                                            </MenuItem>
                                                            <MenuItem onClick={() => { deleteSpace(selectedSpace, 'space'); handleClose(); }}>
                                                                <ReactSVG src={Delete} className="me-3" />Delete
                                                            </MenuItem>
                                                        </Menu>



                                                        <Menu
                                                            id="basic-menu"
                                                            anchorEl={anchorE2}
                                                            open={openChatContext}
                                                            onClose={closeChatContext}

                                                            PaperProps={{
                                                                sx: {
                                                                    boxShadow: 'none',
                                                                    borderRadius: '10px'
                                                                },
                                                                className: 'border',
                                                            }}
                                                            anchorOrigin={{
                                                                vertical: 'bottom',
                                                                horizontal: 'right',
                                                            }}
                                                            transformOrigin={{
                                                                vertical: 'top',
                                                                horizontal: 'left',
                                                            }}
                                                        >
                                                            <MenuItem className="contextMenu" onClick={() => { SplitView(selectedChat); closeChatContext(); }}>
                                                                <ReactSVG src={SplitView} className="me-3" />Open in Split View
                                                            </MenuItem>
                                                            <MenuItem className="contextMenu" onClick={() => { editRecentChat(selectedChat); closeChatContext() }}>
                                                                <ReactSVG src={rename} className="me-3" />Rename
                                                            </MenuItem>
                                                            <MenuItem className="contextMenu"
                                                                onClick={handleSubMenuOpen}>
                                                                <ReactSVG src={AddToSpace} className="me-3" />Add to Space
                                                            </MenuItem>
                                                            <div className="border mx-3"></div>
                                                            <MenuItem onClick={() => { deleteChat(selectedChat, 'chat'); closeChatContext() }}>
                                                                <ReactSVG src={Delete} className="me-3" />Delete
                                                            </MenuItem>
                                                        </Menu>


                                                        <Menu
                                                            anchorEl={subMenuAnchorEl}
                                                            open={Boolean(subMenuAnchorEl)}
                                                            onClose={handleSubMenuClose}
                                                            anchorOrigin={{
                                                                vertical: 'top',
                                                                horizontal: 'right',
                                                            }}
                                                            transformOrigin={{
                                                                vertical: 'top',
                                                                horizontal: 'left',
                                                            }}
                                                            PaperProps={{
                                                                sx: {
                                                                    boxShadow: 'none',
                                                                    borderRadius: '10px'
                                                                },
                                                                className: 'border',
                                                            }}
                                                        >
                                                            <MenuItem onClick={() => { handleSpaceClickAction?.('New Space', selectedChat); handleSubMenuClose(); closeChatContext(); }}>
                                                                New Space
                                                            </MenuItem>
                                                            {spaceDetails.map((space, index) => (
                                                                <MenuItem key={index} onClick={() => { moveToSpace(space, selectedChat); handleSubMenuClose(); closeChatContext(); }}>
                                                                    {space.space_name}
                                                                </MenuItem>
                                                            ))}
                                                        </Menu>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </AccordionDetails>
                        </Accordion>
                    </div>
                )}
                {showDomainChats && domainChats.length > 0 &&

                    <Accordion
                        defaultExpanded
                        disableGutters
                        elevation={0}
                        square
                        sx={{
                            background: "transparent",
                            mt: showSpaces ? "5%" : "0",
                            opacity: isCollapsed ? 0 : 1,
                            pointerEvents: isCollapsed ? 'none' : 'auto',
                            "&:before": { display: "none" },
                        }}
                    >
                        <AccordionSummary
                            expandIcon={<ExpandMoreIcon sx={{ fontSize: "0.975rem" }} />}
                            sx={{
                                minHeight: "24px",
                                padding: "0 8px",
                                "& .MuiAccordionSummary-content": {
                                    margin: "0",
                                },
                                "&.Mui-expanded": {
                                    minHeight: "34px",
                                },
                                "& .MuiAccordionSummary-content.Mui-expanded": {
                                    margin: "0",
                                }
                            }}
                        >
                            <h6
                                className="small m-0"
                                style={{ color: "#444", fontWeight: 700, fontSize: "0.725rem" }}
                            >
                                Domains

                            </h6>
                        </AccordionSummary>

                        <AccordionDetails sx={{
                            padding: "0px 0px 4px 0px"
                        }}>
                            <div
                                style={{
                                    border: '1px',
                                    height: '1px',
                                    width: '95%',
                                    background: 'linear-gradient(to right, rgb(29, 107, 195,0.3), rgb(131, 185, 255,0.3), rgb(255, 139, 213,0.3))',
                                }}
                            />
                            <div
                                className={`${activeComponent == "chatUI"
                                    ? "recentChatsegments"
                                    : "recentSegment"
                                    } mt-2`}
                            >
                                {(domainChats || []).map((domain, index) => {
                                    const color = DOMAIN_COLORS[index % DOMAIN_COLORS.length];
                                    const isActive =
                                        selectedDomain &&
                                        selectedDomain[0]?.domain === domain.key;

                                    return (
                                        <div
                                            key={index}
                                            className={`domain-item d-flex align-items-center cursor-pointer ${isActive ? "active" : ""}`}
                                            onClick={() => {
                                                handleSpaceClickAction?.(domain);
                                                openAccordian(domain.space_name);
                                            }}
                                        >
                                            <span
                                                className="domain-dot"
                                                style={{ backgroundColor: color }}
                                            />

                                            <div className="domain-name">
                                                <OverflowTooltip text={domain.space_name} />
                                            </div>

                                            <div className="domain-count">
                                                {domain.count}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>


                        </AccordionDetails>


                    </Accordion>


                }

                {recentChats && recentChats.data &&

                    <Accordion
                        defaultExpanded
                        disableGutters
                        elevation={0}
                        square
                        sx={{
                            background: "transparent",
                            mt: showSpaces ? "5%" : "0",
                            opacity: isCollapsed ? 0 : 1,
                            pointerEvents: isCollapsed ? 'none' : 'auto',
                            "&:before": { display: "none" },
                        }}
                    >
                        <AccordionSummary
                            expandIcon={<ExpandMoreIcon sx={{ fontSize: "0.975rem" }} />}
                            sx={{
                                minHeight: "24px",
                                padding: "0 8px",
                                "& .MuiAccordionSummary-content": {
                                    margin: "0",
                                },
                                "&.Mui-expanded": {
                                    minHeight: "24px",
                                },
                                "& .MuiAccordionSummary-content.Mui-expanded": {
                                    margin: "0",
                                }
                            }}
                        >
                            <h6
                                className="small m-0"
                                style={{ color: "#444", fontWeight: 700, fontSize: "0.725rem" }}
                            >
                                {recentChats.title}
                            </h6>
                        </AccordionSummary>

                        <AccordionDetails sx={{
                            padding: "0px 0px 4px 0px"
                        }}>
                            <div
                                style={{
                                    border: '1px',
                                    height: '1px',
                                    width: '95%',
                                    background: 'linear-gradient(to right, rgb(29, 107, 195,0.3), rgb(131, 185, 255,0.3), rgb(255, 139, 213,0.3))',
                                }}
                            />
                            <div
                                className={`
                    ${activeComponent == "chatUI" ? "recentChatsegments" : "recentSegment"} 
                    mt-2
                    ${showDomainChats ? "views-mode" : "recent-mode"}
                `}
                            >
                                {recentChats.data.map((data, i) => (
                                    <div key={i}>
                                        {!showDomainChats && (
                                            <p
                                                className="small d-inline p-1 ps-2"
                                                style={{
                                                    backgroundColor: "#fff",
                                                    color: "#444",
                                                    fontWeight: 700,
                                                    fontSize: "0.6rem"
                                                }}
                                            >
                                                {data.date}
                                            </p>
                                        )}

                                        <ul className="list-unstyled">
                                            {data.items.map((chat, index) => (
                                                <div
                                                    key={index}
                                                    className={`
                                        d-flex list-item-wrapper align-items-center chat-wrapper
                                        ${showContextMenu ? " ps-2" : ""}
                                        ${activeSession == chat.id ? "activeSession" : ""}
                                        ${showDomainChats ? "view-item" : ""}
                                    `}
                                                    style={{
                                                        width: "95%",
                                                        marginLeft: '3%',
                                                        display: "flex",
                                                        alignItems: "center",
                                                    }}
                                                >
                                                    <li
                                                        className="cursor-pointer"
                                                        style={{
                                                            display: "flex",
                                                            alignItems: "center",
                                                            minHeight: "24px",
                                                            fontWeight: 400,
                                                            fontSize: "0.7875rem",
                                                            maxWidth: "100%",
                                                            flex: 1,
                                                            minWidth: 0,
                                                            gap: "6px"
                                                        }}
                                                        onClick={() => {
                                                            if (recentChatActions) {
                                                                showChatHistory(chat);
                                                                setActiveSession(chat.id);
                                                            } else if (compName === "promptLibrary") {
                                                                openShowModal(chat);
                                                            }
                                                        }}
                                                    >
                                                        {showDomainChats ? (
                                                            <span className="view-emoji">
                                                                {chat.emoji}
                                                            </span>
                                                        ) : (
                                                            actionDetailsIconMap['SecIcon'] === 'chat' &&
                                                            <ChatBubbleOutlineIcon sx={{ fontSize: "0.975rem" }} />
                                                        )}

                                                        <OverflowTooltip text={chat.chat_name} />
                                                    </li>

                                                    {showContextMenu && (
                                                        <div style={{ flexShrink: 0 }}>
                                                            <div className="icon-on-hover cursor-pointer">
                                                                <ReactSVG
                                                                    src={dots}
                                                                    id="basic-button"
                                                                    aria-controls={openChatContext ? "basic-menu" : undefined}
                                                                    aria-haspopup="true"
                                                                    aria-expanded={openChatContext ? "true" : undefined}
                                                                    onClick={(e) =>
                                                                        recentChatActions ? handleChatHistory(e, chat) : ""
                                                                    }
                                                                />
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>
                                            ))}
                                        </ul>
                                    </div>
                                ))}
                            </div>
                        </AccordionDetails>
                    </Accordion>
                }


            </div>

            {
                compName === 'promptLibrary' && (
                    <ShowCardModal
                        open={cardDetails?.openCard || false}
                        onClose={closeShowCardModal}
                        title={cardDetails?.title}
                        desc={cardDetails?.desc}
                    />
                )
            }

        </div >
    );
};

export default Sidebar;
