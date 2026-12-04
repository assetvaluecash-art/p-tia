import React from 'react'
import { Box } from '@mui/material'
import Sidebar from '../../common/Sidebar';
import { useDispatch, useSelector } from 'react-redux';
import groupPromptsByDate from '../Prompt Library/promptsLibraryFeatures';
import { setIsCreateModalOpen } from '../Prompt Library/promptsLibrarySlice';


export default function KnowledgeFabricSidebarV3() {
  const actionDetails = ['Create New Preset', 'Presets']
  const actionDetailsIconMap = {
    'Presets': 'src/assets/prompt.svg',
    'Create New Preset': 'src/assets/createnewprompt.svg',

  };



  const { data: promptsData } = useSelector((state) => state.promptsManager);

  const dispatch = useDispatch()
  const openModal = () => dispatch(setIsCreateModalOpen({
    open: true,
    visibility: "",
    title: "",
    testingType: "",
    testingPhase: "",
    persona: "",
    desc: "",
    tags: [],
    heading: 'Create New Preset',
    status: '',
    promptId: ''
  }));

  const recentChats = groupPromptsByDate(promptsData)
  const actionMap = {
    'Create New Preset': () => openModal(),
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
        onNewChat={() => openModal()}
        onSearch={() => alert('Search clicked')}
        recentChats={recentChats}

        actionDetails={actionDetails}
        actionDetailsIconMap={actionDetailsIconMap}
        compName='promptLibrary'
      />
    </Box>



  );
}
