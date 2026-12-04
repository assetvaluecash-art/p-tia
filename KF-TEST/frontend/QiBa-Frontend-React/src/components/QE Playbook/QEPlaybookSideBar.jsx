import React from 'react'
import { Box } from '@mui/material'
import Sidebar from '../../common/Sidebar';
import { useSelector } from 'react-redux';
import groupPlayBookByDate from './qeplaybookFeatures';


export default function QEPlaybookSidebar() {




    const actionDetails = []
    const actionDetailsIconMap = {
        'Presets': 'src/assets/prompt.svg',
        'Create New Preset': 'src/assets/createnewprompt.svg',

    };



    const { data: playbookData } = useSelector((state) => state.qeplaybook);





    const recentChats = groupPlayBookByDate(playbookData)
    const actionMap = {

    };
    return (

        <Box
            sx={{
                height: '100%',
                fontSize: '0.975rem',
                fontFamily: "'DM Sans', system-ui, sans-serif !important",
                "& *": { fontFamily: "'DM Sans', system-ui, sans-serif !important" },
            }}
        >
            <Sidebar
                actionMap={actionMap}
                title="Pulse"
                onNewChat={() => console.log("new Chat")}
                onSearch={() => console.log('Search clicked')}
                recentChats={recentChats}

                actionDetails={actionDetails}
                actionDetailsIconMap={actionDetailsIconMap}
            />
        </Box>



    )
}
