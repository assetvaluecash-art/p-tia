import React, { useEffect, useState, useRef } from 'react'
import ChatCompV2 from './ChatCompV2';
import '../../css/ChatLayout.css';
import { ReactSVG } from 'react-svg';
import close from '../../assets/close.svg';
import expand from '../../assets/expand.svg';

import { splitView, eventBus, chatHistory } from '../../common/mitt';
import { fetchChatById } from './chatServiceV2';

import { useLocation } from 'react-router-dom';
import { syncToReddis } from './chatServiceV2';

export default function ChatLayoutV2() {
    const [newWindow, setnewWindow] = useState([]);
    const [mainWidth, setMainWidth] = useState(0);
    const mainRef = useRef(null);
    const location = useLocation();
    const chatRef = useRef(null);


    useEffect(() => {
        if (location.state) {
            setnewWindow([{ id: '', name: '', chatList: [] }]);
        }
    }, [location.state]);


    useEffect(() => {
        setnewWindow([{ id: '', name: '', chatList: [] }])
        // dynamic width
        const updateWidth = () => {
            if (mainRef.current) {
                setMainWidth(mainRef.current.offsetWidth);
            }
        };
        // Initial width
        window.addEventListener('resize', updateWidth); // Update on resize
        const handleNewChat = () => {
            setnewWindow([{ id: '', name: '', chatList: [] }]);
            syncDataToReddis(localStorage.getItem('emailId'))
        };

        const handleSplitView = (value) => {
            console.log(value)
            // addNewWindow({ id: value.id, name: value.chat_name, chatList: [] });
            // requestAnimationFrame(() => {
            //   updateWidth();
            // });
            getChatHistory(value, true);
        };

        const handleChatHistory = (id) => {
            getChatHistory(id, false);
        };

        eventBus.on('NewChat', handleNewChat);
        splitView.on('splitView', handleSplitView);
        chatHistory.on('chatHistory', handleChatHistory);

        return () => {
            window.removeEventListener('resize', updateWidth);
            eventBus.off('NewChat', handleNewChat);
            splitView.off('splitView', handleSplitView);
            chatHistory.off('chatHistory', handleChatHistory);
        };
    }, []);

    const MAX_WINDOWS = 3;

    const addNewWindow = (newObj) => {
        setnewWindow(prev => {
            const trimmed = prev.length >= MAX_WINDOWS ? prev.slice(1) : prev;
            return [...trimmed, newObj];
        });
    };

    const closeLayout = (index) => {
        setnewWindow(prev => prev.filter((_, i) => i != index));
    }

    const expandLayout = (index) => {
        setnewWindow(prev => prev.filter((_, i) => i == index));
    }

    const handleSessionUpdate = (index, newSession) => {
        setnewWindow(prev => {
            const updated = [...prev];
            updated[index] = {
                ...updated[index],
                id: newSession.id,
                name: newSession.title
            };
            return updated;
        });
    };

    const syncDataToReddis = (email) => {
        syncToReddis(JSON.stringify({ "user_email": email, "session_id": "" }))
    }

    const getChatHistory = (value, splitView) => {
        fetchChatById(value.id)
            .then((data) => {
                let sampleChat = data;
                if (splitView) {
                    addNewWindow({ id: value.id, name: value.chat_name, chatList: sampleChat });
                    requestAnimationFrame(() => {
                        updateWidth();
                    });
                } else {
                    setnewWindow([{ id: value.id, name: value.chat_name, chatList: sampleChat }])
                }
            })
            .catch((err) => {
                console.error('Error fetching users:', err);
            });
    }



    useEffect(() => {
        const chat = chatRef.current;
        if (!chat) return;

        let idleTimer;

        const showScrollbar = () => {
            chat.classList.add("active");

            clearTimeout(idleTimer);
            idleTimer = setTimeout(() => {
                chat.classList.remove("active");
            }, 3000);
        };

        const events = ["mousemove", "scroll", "keydown", "wheel", "touchstart"];

        events.forEach(evt =>
            chat.addEventListener(evt, showScrollbar)
        );

        return () => {
            clearTimeout(idleTimer);
            events.forEach(evt =>
                chat.removeEventListener(evt, showScrollbar)
            );
        };
    }, []);
    return (
        <div ref={chatRef} className={`wrapper ${newWindow.length == 1 ? 'p-0' : ''} chatScroll`}  >
            <div className={`chat-layoyt  ${newWindow.length == 1 ? 'p-0' : ''}`}>
                {newWindow.map((window, index) => (
                    <div className='layout' key={index}>
                        {window.name &&
                            <div className='header' style={{ borderLeft: 'none', borderRight: 'none' }}>
                                <div>{window.name}</div>

                                {newWindow.length > 1 &&
                                    <div className='d-flex'>
                                        <ReactSVG className='me-3 cursor-pointer' src={expand} onClick={() => expandLayout(index)} />
                                        <ReactSVG className='cursor-pointer' src={close} onClick={() => closeLayout(index)} />
                                    </div>
                                }

                            </div>
                        }
                        <div className='main-content' ref={mainRef}>
                            <ChatCompV2 parentWidth={mainWidth - 30} totalLayout={newWindow.length} chatHistory={window.chatList} sessionId={window.id} onSessionUpdate={(newSession) => handleSessionUpdate(index, newSession)} />
                        </div>
                    </div>
                ))}

            </div>

        </div>
    )
}
