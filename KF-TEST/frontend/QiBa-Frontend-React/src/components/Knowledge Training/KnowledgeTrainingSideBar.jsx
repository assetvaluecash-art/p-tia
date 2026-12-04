import React from 'react'
import Sidebar from '../../common/Sidebar';


export default function KnowledgeTrainingSideBar() {




    return (

        <Sidebar
            actionMap={{}}
            title="Pulse"
            onNewChat={() => console.log("new chat")}
            onSearch={() => console.log('Search clicked')}
            recentChats={{}}

            actionDetails={[]}
            actionDetailsIconMap={{}}
        />



    );
}
