import React, { useState, useEffect, useRef } from 'react'
import { Typography } from '@mui/material';
import EditableCards from './EditableCards';
import TCGenerationAgentV2 from '../Test Agent/TCGenerationAgentV2/TCGenerationAgentV2';
import { fetchAgent } from '../Test Agent/TestAgentService';
import DefectLeakageAnalysisAgent from '../Test Agent/Agents/Defect Leakage Analysis Agent/DefectLeakageAnalysisAgent';
import S2D from '../Test Agent/S2D/S2d';
import {Demo} from '../Test Agent/CLI/CliAgent'
import {PulseNativeWrapper} from '../Test Agent/PulseNative/PulseNative'
import BddGenerationAgent from '../Test Agent/BDD Generation Agent/BddGenerationAgent'


export default function AgenticWorkflow() {
    const [filteredCard, setFilteredCards] = useState(null);
    const [selectAgent, setSelectedAgent] = useState(null)
    console.log(selectAgent)
    const hasFetched = useRef(false);
    const releaseAgents = [
        {
            title: 'Defect Leakage Analysis Agent'
        },
        // { title: 'Test Case Generation Agent V2' }
    ]


    const newAgentData = [
        { title: 'Test Case Generation Agent V2', newTitle: 'Story to Design QE Workflow', newDesc: 'Transforms raw business stories into test-ready design artifacts by enriching them with testable acceptance criteria, functional intent, risk signals, and reuse-aware insights impact test scenarios, BDD feature files, and execution-prioritized test cases.' },
        { title: 'Defect Leakage Analysis Agent', newTitle: 'Closed-Loop Release Intelligence', newDesc: 'Closed-loop workflow analyzing defects, predicting risks, preventing failures, continuously learning' }
    ]

    useEffect(() => {

        // setFilteredCards([{
        // agent_id: 10,
        // title: "Story to Design QE Workflow",
        // testingPhase: "Test Design",
        // persona: "Test Engineer / SDET",
        // desc: "Transforms raw business stories into test-ready design artifacts by enriching them with testable acceptance criteria, functional intent, risk signals, and reuse-aware insights impact test scenarios, BDD feature files, and execution-prioritized test cases.",
        // createdby: null,
        // createdon: "2025-10-04T06:54:34.041Z",
        // updatedby: null,
        // updatedon: "2025-10-04T06:54:34.041Z",
        // status: "Active"
        // }]);
    }, []);

    useEffect(() => {
        if (!hasFetched.current) {
            hasFetched.current = true;
            fetchAllAgent();

        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])




    const handleCardClick = (data) => {
        setSelectedAgent(data)

    }

    const backToHome = () => {
        setSelectedAgent(null)
    }

    // const fetchAllAgent = async () => {
    //     fetchAgent()
    //         .then((data) => {

    //             const tempFilteredData = data.filter((agent) =>
    //                 releaseAgents.some((rel) => rel.title === agent.title)
    //             );


    //             const finalData = tempFilteredData.map((agent) => {
    //                 const matchedAgent = newAgentData.find(
    //                     (item) => item.title === agent.title
    //                 );

    //                 if (matchedAgent) {
    //                     return {
    //                         ...agent,
    //                         title: matchedAgent.newTitle,
    //                         desc: matchedAgent.newDesc,
    //                     };
    //                 }


    //                 return agent;
    //             });
    //             setFilteredCards(finalData)

    //         }
    //         )
    //         .catch((err) => {
    //             console.error('Error fetching users:', err);
    //         });
    // };

    const fetchAllAgent = async () => {
        fetchAgent()
            .then((data) => {

                const tempFilteredData = data.filter((agent) =>
                    releaseAgents.some((rel) => rel.title === agent.title)
                );

                const finalData = tempFilteredData.map((agent) => {
                    const matchedAgent = newAgentData.find(
                        (item) => item.title === agent.title
                    );

                    if (matchedAgent) {
                        return {
                            ...agent,
                            title: matchedAgent.newTitle,
                            desc: matchedAgent.newDesc,
                        };
                    }

                    return agent;
                });


                const staticCard = {
                    agent_id: 21,
                    title: "Story To Design QE Workflow",
                    testingPhase: "Test Design",
                    persona: "Test Engineer / SDET",
                    desc: "Transforms raw business stories into test-ready design artifacts by enriching them with testable acceptance criteria, functional intent, risk signals, and reuse-aware insights impact test scenarios, BDD feature files, and execution-prioritized test cases.",
                    createdby: null,
                    createdon: "2025-12-09T17:33:45.270Z",
                    updatedby: null,
                    updatedon: "2025-12-09T17:33:45.270Z",
                    status: "Active"
                };

                const staticCliV2Card = {
                    agent_id: 22,
                    title: "Closed-Loop Release Intelligence V2",
                    testingPhase: "Test Design",
                    persona: "Test Engineer / SDET",
                    desc: "Closed-loop workflow analyzing defects, predicting risks, preventing failures, continuously learning",
                    createdby: null,
                    createdon: "2025-12-09T17:33:45.270Z",
                    updatedby: null,
                    updatedon: "2025-12-09T17:33:45.270Z",
                    status: "Active"
                };

                const staticTestScriptCard = {
                    agent_id: 999,
                    title: "Test Script and Execution Agent",
                    testingPhase: "Test Automation",
                    persona: "Test Engineer / SDET",
                    desc: "Transforms approved BDD scenarios into reusable UI and API automation scripts, then executes them with phase-based validation, evidence capture, Allure reporting, and release-ready delivery.",
                    createdby: null,
                    createdon: "2025-12-09T17:33:45.270Z",
                    updatedby: null,
                    updatedon: "2025-12-09T17:33:45.270Z",
                    status: "Active"
                };

                const staticTestScriptCardDemo = {
                    agent_id: 1003,
                    title: "Test Script and Execution Agent - Demo",
                    testingPhase: "Test Automation",
                    persona: "Test Engineer / SDET",
                    desc: "Transforms approved BDD scenarios into reusable UI and API automation scripts, then executes them with phase-based validation, evidence capture, Allure reporting, and release-ready delivery.",
                    createdby: null,
                    createdon: "2025-12-09T17:33:45.270Z",
                    updatedby: null,
                    updatedon: "2025-12-09T17:33:45.270Z",
                    status: "Active"
                };

                const staticFunctionalCoverageCard = {
                    agent_id: 1000,
                    title: "Functional Coverage Agent",
                    testingPhase: "Coverage Analysis",
                    persona: "Test Engineer / QA Lead",
                    desc: "Evalutes functional test coverage across applictaion code. Swagger APIs, BRD/FRD documents, and live application exploration by comparing eacg source against existing test cases to identify coverage gaps and missing scenarios",
                    createdby: null,
                    createdon: "2025-10-29T17:33:45.270Z",
                    updatedby: null,
                    updatedon: "2025-10-29T17:33:45.270Z",
                    status: "Active"
                };

                 const staticControlTestingCard = {
                    agent_id: 1001,
                    title: "Control Testing Agent",
                    testingPhase: "Control Validation",
                    persona: "Control Tester / QA Lead",
                    desc: "Executes control test procedures through an agentic workflow by reviewing inputs, generating agentic test steps, validating results, and providing a clear execution summary with pass/fail status, evidence, and key insights",
                    createdby: null,
                    createdon: "2025-10-29T17:33:45.270Z",
                    updatedby: null,
                    updatedon: "2025-10-29T17:33:45.270Z",
                    status: "Active"
                };

                const staticBddGenerationCard = {
                    agent_id: 1002,
                    title: "API Test Design Agent",
                    testingPhase: "Test Design",
                    persona: "Automation Engineer / SDET",
                    desc: "Generate contract-driven API BDD scenarios and API contracts",
                    createdby: null,
                    createdon: "2025-10-04T06:54:34.041Z",
                    updatedby: null,
                    updatedon: "2025-10-04T06:54:34.041Z",
                    status: "Active"
                };

                const updatedData = [staticCard, staticCliV2Card, staticTestScriptCard, staticControlTestingCard, staticFunctionalCoverageCard, staticTestScriptCardDemo, staticBddGenerationCard, ...finalData];

                setFilteredCards(updatedData);
            })
            .catch((err) => {
                console.error('Error fetching users:', err);
            });
    };
    
useEffect(() => {
  if (selectAgent?.title === 'Functional Coverage Agent') {
    window.open('http://192.168.68.17:8011/', '_blank');
    backToHome()
  } else if (selectAgent?.title === 'Control Testing Agent') {
    window.open('http://192.168.68.17:8083/', '_blank');
    backToHome()
  }
  else if (selectAgent?.title === 'Test Script and Execution Agent - Demo') {
    window.open('http://192.168.68.21:8083/', '_blank');
    backToHome()
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
}, [selectAgent]);
    return (
        <div className={`wrapper`}  >
            <div>
                {selectAgent ? (




                    selectAgent.title === "Closed-Loop Release Intelligence" ? (
                        <DefectLeakageAnalysisAgent title={selectAgent.title} desc={selectAgent.desc} backToHome={backToHome} />
                    ) : selectAgent.title === "Closed-Loop Release Intelligence V2" ? (
                        <Demo backToHome={backToHome} />
                    ) : selectAgent.title === "Story to Design QE Workflow V2" ? (
                        <div className='overflow-y-auto overflow-x-hidden h-100 invisible-scrollbar'>
                            <TCGenerationAgentV2 backToHome={backToHome} />
                            {/* <S2d backToHome={backToHome} /> */}
                            

                            
                            
                            
             
                        </div>
                       
                    ) : selectAgent.title === "Story To Design QE Workflow" ? (
                        <div className='overflow-y-auto overflow-x-hidden h-100 invisible-scrollbar'>
                            {/* <TCGenerationAgentV2 backToHome={backToHome} /> */}
                            <S2D backToHome={backToHome} />
                        </div>
                    ) : selectAgent.title === "Test Script and Execution Agent" ? (
                        <div className='overflow-y-auto overflow-x-hidden h-100 invisible-scrollbar'>
                            <PulseNativeWrapper backToHome={backToHome} />
                        </div>
                    ) : selectAgent.title === "API Test Design Agent" ? (
                        <div className='overflow-y-auto overflow-x-hidden h-100 invisible-scrollbar'>
                            <BddGenerationAgent backToHome={backToHome} />
                        </div>
                    ) : null 
                ) : (
                    <div className='card-segment p-3 invisible-scrollbar' >
                        <div className='row g-4'>
                            {(Array.isArray(filteredCard) && filteredCard.length > 0) ? [...filteredCard]
                                .reverse()
                                .map((card, index) => (
                                    <div className='col-sm-12 col-md-6 col-lg-4' key={index}>
                                        <EditableCards
                                            cardData={card}
                                            handleCardClick={() => handleCardClick(card)}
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
                )
                }

            </div>
        </div>
    )
}
