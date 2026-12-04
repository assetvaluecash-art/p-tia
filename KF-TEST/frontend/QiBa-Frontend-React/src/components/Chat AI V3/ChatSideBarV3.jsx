import React, { useEffect, useRef, useState } from 'react'
import Sidebar from '../../common/Sidebar';
import { fetchChatSpace, createChatSpace, deleteChatSpace, fetchChatList, moveToSpaceAPI, deleteRecentChat, editChatName, removeFromSpaceAPI, fetchDeepAgentSessions } from '../Chat AI V2/chatServiceV2';
import { Modal, Box, Button, Stack, Backdrop } from '@mui/material';
import getUserDataFromLocalStorage from '../LocalStorage/localStorageService';

import '../../css/chat.css';

import { eventBus, splitView, chatHistory, recentChat } from '../../common/mitt';
import DeleteConfirmationModal from '../../common/DeleteConfirmation';
import { showAlert } from '../../common/AlertMessage';

const style = {

    position: 'absolute',
    top: '50%',
    left: '50%',
    transform: 'translate(-50%, -50%)',
    width: 400,
    bgcolor: 'background.paper',
    borderRadius: 2,
    boxShadow: 24,
    p: 2,
    outline: 'none',
    overflowY: 'auto',
};

export default function ChatSideBarV3() {
    const hasFetched = useRef(false);
    const [spaceDetails, setChatSpace] = useState([]);
    const [createSpace, setcreateSpace] = useState(false);
    const [spaceName, setSpaceName] = useState('');
    const [editDetails, setEditDetails] = useState(null);
    const [chatList, setChatList] = useState([]);
    const [editChat, setEditChat] = useState(false);
    const [chatDetails, setChatDetails] = useState({});
    const [openConfirmationModal, setConfirmationModal] = useState(false);
    const [selectedDeleteItem, setDeleteItem] = useState({});
    const [activeChat, setActiveChat] = useState('');
    const [submitSpace, setSubmitSpace] = useState(false);
    const [selectedChat, setSelectedChat] = useState('');
    const [errorMsg, setErrorMsg] = useState('');

    const [showSearch, setShowSearch] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [allChatList, setAllChatList] = useState([]);
    useEffect(() => {
        if (!searchQuery.trim()) {
            setChatList({ title: 'Recent Chat', data: allChatList });
            return;
        }

        const q = searchQuery.trim().toLowerCase();

        const filtered = allChatList
            .map(group => ({
                ...group,
                items: group.items.filter(item =>
                    (item.chat_name || '').toLowerCase().includes(q)
                )
            }))
            .filter(group => group.items.length > 0);

        setChatList({ title: 'Recent Chat', data: filtered });
    }, [searchQuery, allChatList]);

    useEffect(() => {
        if (hasFetched.current) return;
        hasFetched.current = true;
        // fetchSpace();
        getChatList();
    }, [])

    useEffect(() => {
        const handleChatList = (value) => {
            if (value) {
                getChatList();
            }
        }
        recentChat.on('recentChat', handleChatList);
        return () => {
            recentChat.off('recentChat', handleChatList);
        };
    })

    const actionDetails = ['New Chat', 'Search Chat']
    // const actionDetailsIconMap = {
    //     'New Chat': 'src/assets/chatnew.svg',
    //     'Search Chat': 'src/assets/search.svg',
    //     'New Space': 'src/assets/spacenew.svg',
    //     'Default': 'src/assets/space.svg'
    // };

    const actionDetailsIconMap = {
        'New Chat': 'src/assets/chatnew.svg',
        'Search Chat': 'src/assets/search.svg',
        'New Space': 'chat',
        'Default': 'chat',
        'SecIcon': 'chat'
    };

    // events
    const actionMap = {
        'New Chat': () => { eventBus.emit('NewChat') },
        'Search Chat': () => { setShowSearch(true); },
    };

    const handleSpaceClickAction = (spaceName, selectedItem) => {
        console.log('Clicked:', spaceName, selectedChat);
        if (selectedItem) {
            setSelectedChat(selectedItem)
        }
        if (spaceName == 'New Space') {
            setcreateSpace(true)
        }
    };

    const editChatSpace = (spaceName) => {
        console.log('Clicked:', spaceName);
        setcreateSpace(true)
        setSpaceName(spaceName.space_name);
        setEditDetails(spaceName);
    };

    const deleteSpace = (space) => {
        console.log('Clicked:', space);
        deleteChatSpace(space.id)
            .then(() => {
                // fetchSpace();
                setConfirmationModal(false)
            })
            .catch((err) => {
                console.error('Error fetching users:', err);
            });
    };

    const SplitView = (value) => {
        splitView.emit('splitView', value)
    };


    // const fetchSpace = () => {
    //     // get chat space
    //     fetchChatSpace()
    //         .then((data) => {
    //             setChatSpace(data.chatSpaces)
    //         })
    //         .catch((err) => {
    //             console.error('Error fetching users:', err);
    //         });
    // }

    const CreateSpace = () => {
        setSubmitSpace(true);
        let obj = { "space_name": spaceName.trim() }
        if (spaceName.trim()) {
            CreateOrEditSpace(obj);
            setSubmitSpace(false);
        }
    };

    const EditSpace = () => {
        setSubmitSpace(true);
        let obj = { "id": editDetails.id, "space_name": spaceName.trim() }
        if (spaceName.trim()) {
            CreateOrEditSpace(obj);
            setEditDetails(null)
        }
    };

    const CreateOrEditSpace = (value) => {
        setErrorMsg('')
        createChatSpace(value)
            .then((res) => {
                setcreateSpace(false)
                setSpaceName('');
                // fetchSpace();
                if (selectedChat) {
                    moveToSpace(res.chatSpace, selectedChat)
                }
            })
            .catch((err) => {
                showAlert(err?.response?.data?.message)
            });
    }

    const getChatList = () => {
        const { userId } = getUserDataFromLocalStorage();

        fetchDeepAgentSessions(userId, false)
            .then((sessions) => {
                const formatDate = (dateStr) => {
                    const date = new Date(dateStr);
                    const options = { day: '2-digit', month: 'short', year: 'numeric' };
                    return date.toLocaleDateString('en-US', options);
                };

                const todayStr = new Date().toISOString().split('T')[0];
                const grouped = {};

                sessions.forEach((session) => {
                    const dateKey = session.created_at.split('T')[0];
                    const label = dateKey === todayStr
                        ? `Today, ${formatDate(dateKey)}`
                        : formatDate(dateKey);

                    if (!grouped[label]) grouped[label] = [];

                    grouped[label].push({
                        id: session.session_id,
                        chat_name: session.title,
                        createdon: session.created_at,
                        updatedon: session.updated_at,
                        message_count: session.message_count
                    });
                });

                const groupedList = Object.entries(grouped).map(([date, items]) => ({ date, items }));

                setAllChatList(groupedList);
                setChatList({
                    title: 'Recent Chat',
                    data: groupedList
                });
            })
            .catch((err) => console.error('Error fetching deep agent sessions:', err));
    };

    const showChatHistory = (value) => {
        setActiveChat(value);
        chatHistory.emit('chatHistory', value)
    };

    const moveToSpace = (space, chat) => {
        moveToSpaceAPI(space.id, chat.id).then(() => {
            // fetchSpace();
            getChatList();
        })
            .catch((err) => {
                console.error('Error fetching users:', err);
            });
    }

    const editRecentChat = (chat) => {
        console.log(chat)
        setEditChat(true)
        setChatDetails({ 'id': chat.id, 'chat_name': chat.chat_name })
    }

    const saveChatName = () => {
        console.log(chatDetails)
        editChatName(JSON.stringify(chatDetails))
            .then((data) => {
                if (data.message == 'chatSession updated successfully') {
                    setEditChat(false)
                    setChatDetails({});
                    getChatList();
                }
            })
            .catch((err) => {
                console.error('Error fetching users:', err);
            });
        setEditChat(false)
    }
    const deleteChat = (chat) => {
        deleteRecentChat(chat.id)
            .then(() => {
                setConfirmationModal(false)
                getChatList();
                // fetchSpace();
                if (chat.id == activeChat.id) {
                    eventBus.emit('NewChat')
                }
            })
            .catch((err) => {
                console.error('Error fetching users:', err);
            });
    }

    const handleDelete = (chat, type) => {
        let title = type == 'chat' ? 'Delete Chat ?' : 'Delete Space ?';
        let message = `This will permanently delete <b>${type == 'chat' ? chat.chat_name : chat.space_name}</b>?`
        setDeleteItem({ type: type, value: chat, message: message, title: title })
        setConfirmationModal(true)
    }

    const deleteItems = () => {
        if (selectedDeleteItem.type == 'chat') {
            deleteChat(selectedDeleteItem.value)
        } else {
            deleteSpace(selectedDeleteItem.value)
        }

    }

    const removeFromSpace = (value) => {
        removeFromSpaceAPI(value.spaceId, value.id).then(() => {
            // fetchSpace();
            getChatList();
        })
            .catch((err) => {
                console.error('Error fetching users:', err);
            });
    }

    const closeCreateSpace = () => { setcreateSpace(false); setEditDetails(null); setSubmitSpace(false); setSelectedChat(''); setSpaceName('') };
    return (
        <div>
            <Sidebar
                title="Pulse"
                actionMap={actionMap}
                handleSpaceClickAction={handleSpaceClickAction}
                editSpace={editChatSpace}
                deleteSpace={handleDelete}
                SplitView={SplitView}
                showChatHistory={showChatHistory}
                moveToSpace={moveToSpace}
                recentChats={chatList}
                editRecentChat={editRecentChat}
                deleteChat={handleDelete}
                spaceDetails={spaceDetails}
                actionDetails={actionDetails}
                actionDetailsIconMap={actionDetailsIconMap}
                showSpaces={false}
                showContextMenu={true}
                recentChatActions={true}
                activeComponent='chatUI'
                removeFromSpace={removeFromSpace}
                searchActive={showSearch}
                searchValue={searchQuery}
                onSearchChange={(e) => setSearchQuery(e.target.value)}
                onSearchClose={() => { setShowSearch(false); setSearchQuery(''); }}
            />

            <Modal
                aria-labelledby="transition-modal-title"
                aria-describedby="transition-modal-description"
                open={createSpace}
                closeAfterTransition
                slots={{ backdrop: Backdrop }}
                slotProps={{
                    backdrop: {
                        timeout: 500,
                    },
                }}
            >
                <Box sx={style}>
                    <div className='sub-title'>Space Name</div>
                    <input className={`form-control mt-3 mb-1 ${submitSpace && spaceName.trim() == '' ? 'is-invalid' : ''}`} placeholder='Space Name' value={spaceName} onChange={(e) => setSpaceName(e.target.value)} />
                    {errorMsg && (
                        <span style={{ color: 'red' }}>
                            {errorMsg}
                        </span>
                    )}
                    <Stack className='float-end mt-3' spacing={2} direction="row">
                        <Button variant="text" onClick={() => { closeCreateSpace(); setErrorMsg('') }}>Cancel</Button>
                        <Button variant="contained" onClick={editDetails == null ? CreateSpace : EditSpace}>{editDetails == null ? 'Create Space' : 'Edit Space'}</Button>
                    </Stack>
                </Box>
            </Modal>


            {/* edit recent chat */}
            <Modal
                aria-labelledby="transition-modal-title"
                aria-describedby="transition-modal-description"
                open={editChat}
                closeAfterTransition
                slots={{ backdrop: Backdrop }}
                slotProps={{
                    backdrop: {
                        timeout: 500,
                    },
                }}
            >
                <Box sx={style}>
                    <div className='sub-title'>Chat Name</div>
                    <input className='form-control my-3' placeholder='Space Name' value={chatDetails.chat_name} onChange={(e) => setChatDetails({ ...chatDetails, chat_name: e.target.value })} />
                    <Stack className='float-end' spacing={2} direction="row">
                        <Button variant="text" onClick={() => setEditChat(false)}>Cancel</Button>
                        <Button variant="contained" onClick={saveChatName}>Save</Button>
                    </Stack>
                </Box>
            </Modal>

            <DeleteConfirmationModal
                open={openConfirmationModal}
                onClose={() => setConfirmationModal(false)}
                onConfirm={deleteItems}
                message={selectedDeleteItem.message}
                title={selectedDeleteItem.title}
            />

        </div>

    );
}
