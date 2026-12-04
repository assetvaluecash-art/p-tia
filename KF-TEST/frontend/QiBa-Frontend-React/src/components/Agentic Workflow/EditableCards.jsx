import React, {useState, useRef, useEffect } from 'react'
import {
    Box,
    Card,
    CardContent,
    Typography,
    IconButton,
    Menu,
    Stack

} from "@mui/material";
import personasvg from '../../assets/personasvg.svg';
import testingPhasesvg from '../../assets/testingPhasesvg.svg';

import ShowCardModal from "../Prompt Library/Popup Modal/ShowCardModal";


const EditableCards = ({ cardData, handleCardClick }) => {
const descRef = useRef(null);
const [isOverflow, setIsOverflow] = useState(false);
const [showCardModalOpen, setShowCardModalOpen] = useState(false);
const [selectedCard, setSelectedCard] = useState(null);
    
    useEffect(() => {
    const checkOverflow = () => {
        if (descRef.current) {
        const el = descRef.current;
        setIsOverflow(el.scrollHeight > el.clientHeight);
        }
    };

    checkOverflow(); // initial check
    window.addEventListener('resize', checkOverflow);

    return () => window.removeEventListener('resize', checkOverflow);
    }, [cardData.desc]);

    
    const openShowCardModal = (card) => {
        console.log(card)
        setSelectedCard(card);
        setShowCardModalOpen(true);
    };

    const closeShowCardModal = () => {
        setShowCardModalOpen(false);
        setSelectedCard(null);
    };



    return (
        <>
        <Card sx={{
            overflowX: "auto",
            border: '1px solid #E3E6EA',
            boxShadow: '0px 2px 4px 0px #19213D14',
            position: "relative",
            backgroundColor: 'transparent',
            cursor: 'pointer',
            background: '#ffffff',
            borderRadius: '7.5px',
            height: '210px',
            "&:hover": {
                backgroundColor: "#FAFBFF",
                cursor: "pointer",
            },
        }}
            onClick={() => handleCardClick(cardData)}
        >
            <CardContent sx={{ padding: '16px !important'}}>
                <div className='d-flex justify-content-between align-items-center pb-1'>
                    <Typography fontWeight="800" fontSize={12} color='#444444'>
                        {cardData.title}
                    </Typography>
                </div>
                <div className='mt-1 mb-1'>

                <div className="mt-1 mb-1" style={{ flexGrow: 1 }}>
                    <Typography
                        fontWeight="400"
                        fontSize={12}
                        color="#444444"
                        sx={{
                        display: '-webkit-box',
                        WebkitLineClamp: 4, // Limit to 4 lines
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        }}
                        ref={descRef}
                    >
                        {cardData.desc}
                    </Typography>
                    {isOverflow && (
                        <span
                            onClick={($event) =>{$event.stopPropagation(), openShowCardModal(cardData)}}
                            style={{
                            color: '#1154B6',
                            fontWeight: 'bold',
                            cursor: 'pointer',
                            userSelect: 'none',
                            }}
                        >
                            see more
                        </span>
                    )}
                </div>

                </div>
                <div style={{position: 'absolute', bottom: '20px'}}>
                    <Stack
                        direction="row"
                        spacing={0.75}
                        flexWrap="wrap"
                        alignItems="center"
                    >
                        <Box
                            sx={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                borderRadius: '12px',
                                pr: 2,
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                marginLeft: '0 !important'
                            }}
                        >
                            <img
                                src={testingPhasesvg}
                                height={14}
                                width={14}
                                style={{ marginRight: 6 }}
                            />
                            <Typography
                                variant="body2"
                                sx={{
                                    fontSize: '9px',
                                    fontWeight: '400',
                                    color: '#444444'
                                }}
                            >
                                {cardData.testingPhase}
                            </Typography>
                        </Box>
                        <Box
                            sx={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                borderRadius: '12px',
                                pr: 1.5,
                                py: 1,
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                marginLeft: '0 !important'
                            }}
                        >
                            <img
                                src={personasvg}
                                height={14}
                                width={14}
                                style={{ marginRight: 6 }}
                            />
                            <Typography
                                variant="body2"
                                sx={{
                                    fontSize: '9px',
                                    fontWeight: '400',
                                    color: '#444444'
                                }}
                            >
                                {cardData.persona}
                            </Typography>
                        </Box>

                    </Stack>
                </div>
            </CardContent>

        </Card>


        {selectedCard && (
            <ShowCardModal
            open={showCardModalOpen}
            onClose={closeShowCardModal}
            title={selectedCard.title}
            desc={selectedCard.desc}
            />
        )}
      </>
    )
}


export default EditableCards;
