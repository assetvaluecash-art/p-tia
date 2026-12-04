import { configureStore } from '@reduxjs/toolkit';
import promptsLibrarySlice from '../components/Prompt Library/promptsLibrarySlice';
import chatAiDetails from '../components/Chat AI/chatAiSlice'
import chatAiDetailsV2 from '../components/Chat AI V2/chatAiSliceV2'
import qeplaybookSlice from '../components/QE Playbook/qeplaybookSlice';
import testAgentSlice from '../components/Test Agent/testAgentSlice'
import sidebarSlice from '../common/sidebarSlice'
import s2dSlice from '../components/Test Agent/S2D/s2dSlice'
import atlasSlice from '../components/Atlas/atlasSlice'
import menuSlice from '../store/menuSlice'
import tokenUsageSlice from '../common/tokenUsageSlice'

export const store = configureStore({
  reducer: {
    promptsManager: promptsLibrarySlice,
    chatAiDetails: chatAiDetails,
    qeplaybook: qeplaybookSlice,
    testAgent: testAgentSlice,
    sidebar: sidebarSlice,
    s2d: s2dSlice,
    chatAiDetailsV2: chatAiDetailsV2,
    atlas : atlasSlice,
    menu : menuSlice,
    tokenUsage:tokenUsageSlice

  },
});
