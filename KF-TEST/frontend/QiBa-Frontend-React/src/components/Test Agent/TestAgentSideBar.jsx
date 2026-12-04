import React, { useEffect, useState } from 'react'
import Sidebar from '../../common/Sidebar';
import { useSelector } from 'react-redux';
import groupTestAgentByDate from './testAgentFeature';


export default function TestAgentSideBar() {
    const [recentAgent, setRecentAgent] = useState([]);
    const { data, selectedTestAgentDetails } = useSelector((state) => state.testAgent)


    useEffect(() => {
        Agent();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [data]);



    const Agent = () => {
        const AgentList = groupTestAgentByDate(data)
        setRecentAgent(AgentList);
    }





    return (

        <Sidebar
            actionMap={{}}
            title="Pulse"
            onNewChat={() => console.log("new chat")}
            onSearch={() => console.log('Search clicked')}
            recentChats={recentAgent}
            actionDetails={[]}
            actionDetailsIconMap={{}}
            showRoute={selectedTestAgentDetails?.title == "Test Case Generation Agent V2"}
        />



    );
}
