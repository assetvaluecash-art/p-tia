import React from 'react'
import AllPromptsSearch from '../Prompt Library/AllPromptsSearch'
import FilterChips from '../Prompt Library/FilterChips'
import FilterDropdowns from '../Prompt Library/FilterDropdowns'

import EditableCards from './EditableCards'
import TestAgent from './TestAgent'
import { useSelector } from 'react-redux'

export default function TestAgentWrapper({ allowWrapper = true }) {

    const { showChat } = useSelector((state) => state.testAgent);

    return (
        <div className={allowWrapper ? 'wrapper' : undefined}>
            {!showChat && <AllPromptsSearch comp='testAgent' />}
            <div className="d-flex align-items-start">
                <div className="flex-grow-1" style={{ flexBasis: '60%' }}>
                    {!showChat && <FilterChips comp="testAgent" />}
                </div>
                <div style={{ flexBasis: '40%', display: 'flex', justifyContent: 'flex-end' }}>
                    {!showChat && <FilterDropdowns comp="testAgent" />}
                </div>

            </div>


            <div style={{ maxWidth: showChat ? '100%' : '100%' }}>
                <TestAgent />
            </div>

        </div>
    )
}
