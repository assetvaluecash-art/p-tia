import React from 'react'
import { Box } from '@mui/material'
import AllPromptsSearch from '../Prompt Library/AllPromptsSearch'
import FilterChips from '../Prompt Library/FilterChips'
import FilterDropdowns from '../Prompt Library/FilterDropdowns'

import EditableCards from './EditableCards'

export default function QEplaybook({ allowWrapper = true }) {



    return (
        <Box
            className={allowWrapper ? 'wrapper' : undefined}
            sx={{
                fontSize: '0.975rem',
                fontFamily: "'DM Sans', system-ui, sans-serif !important",
                "& *": { fontFamily: "'DM Sans', system-ui, sans-serif !important" },
            }}
        >
            <AllPromptsSearch comp='playbook' />
            <div className="d-flex align-items-start">
                <div className="flex-grow-1" style={{ flexBasis: '60%' }}>
                    <FilterChips comp="playbook" />
                </div>
                <div style={{ flexBasis: '40%', display: 'flex', justifyContent: 'flex-end' }}>
                    <FilterDropdowns comp="playbook" />
                </div>

            </div>


            <div style={{ maxWidth: '100%' }}>
                <EditableCards allowWrapper={allowWrapper} />
            </div>

        </Box>
    )
}
