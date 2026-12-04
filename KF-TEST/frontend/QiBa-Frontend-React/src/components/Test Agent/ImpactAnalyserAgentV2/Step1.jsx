import React, { useState } from 'react';
import { Button } from '@mui/material';

export default function Step1({ data, proceed, hideButton }) {
    console.log({ data })

    const [showButton, setShowButton] = useState(true)

    if (!data) return null;

    const tags =
        Array.isArray(data.domain_tags) && data.domain_tags.length > 0
            ? data.domain_tags.map((tag) => tag.term)
            : [];


    const proceedFun = () => {
        setShowButton(false)
        proceed()
    }

    return (
        <>
            <div
                style={{
                    backgroundColor: 'rgba(252, 252, 254, 1)',
                    padding: '16px',
                    marginTop: '16px',

                }}
            >
                <h5 style={{ fontWeight: 'bold' }}>Aligned to domain ontology</h5>
                {/* <p style={{ color: 'rgba(0, 0, 0, 0.6)' }}>Preview</p> */}

                <div
                    style={{
                        display: 'grid',
                        gridTemplateColumns: '1fr 1fr',
                        marginTop: '12px',
                        gap: '12px',
                    }}
                >

                    <div>
                        <h6 style={{ fontWeight: 'bold' }}>Received User Story</h6>

                        <div style={{ borderTop: '1px solid rgba(0, 0, 0, 0.2)', paddingLeft: '2%' }}>
                            <p
                                style={{
                                    marginTop: '8px',
                                    whiteSpace: 'pre-line',
                                    lineHeight: '1.6',
                                    fontSize: '12px',
                                    color: '#333',
                                }}
                            >
                                {data?.change_user_story || 'No Story Found'}
                            </p>
                        </div>
                    </div>


                    <div >
                        <h6 style={{ fontWeight: 'bold' }}>Aligned to domain Tags</h6>

                        <div style={{ backgroundColor: 'rgba(246, 246, 255, 1)', borderTop: '1px solid rgba(0, 0, 0, 0.2)' }}>
                            <div style={{ paddingLeft: '2%' }} >
                                <p
                                    style={{
                                        marginTop: '8px',
                                        whiteSpace: 'pre-line',
                                        lineHeight: '1.6',
                                        fontSize: '12px',
                                        color: '#333',

                                    }}
                                >
                                    {data?.change_user_story || 'No Story Found'}
                                </p>

                                {tags.length > 0 && (
                                    <p
                                        style={{
                                            marginTop: '10px',
                                            fontWeight: 600,
                                            color: '#000',

                                        }}
                                    >
                                        TAGS: {tags.join(', ')}
                                    </p>
                                )}
                            </div>
                        </div>

                    </div>
                </div>



            </div>
            <div style={{ marginTop: '20px', textAlign: 'left' }}>
                {(showButton && !hideButton) && <Button
                    variant="contained"
                    sx={{
                        backgroundColor: 'rgba(20, 86, 183, 1)',
                        color: '#fff',
                        padding: '8px 16px',
                        borderRadius: '20px !important',
                        fontSize: '12px',
                        textTransform: 'none',
                        '&:hover': {
                            backgroundColor: '#1e40af',
                        },
                    }}
                    onClick={proceedFun}
                >
                    See Impacted Paths
                </Button>}

            </div>
        </>
    );
}
