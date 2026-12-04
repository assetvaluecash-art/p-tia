import React from 'react';
import { Box, Chip } from '@mui/material';
import { useDispatch, useSelector } from 'react-redux';
import {

  setFilterChip as setFilterChipPrompts,

} from './promptsLibrarySlice';


import {
  setFilterChip as setFilterChipPlaybook,
} from '../QE Playbook/qeplaybookSlice';

import {
  setFilterChip as setFilterChipTestAgent,
}
  from '../Test Agent/testAgentSlice'

export default function FilterChips({ comp }) {
  const dispatch = useDispatch();
  const { filterChip, filterChipOptions } = useSelector((state) => {
    switch (comp) {
      case 'promptLibrary':
        return state.promptsManager;
      case 'playbook':
        return state.qeplaybook;
      case 'testAgent':
        return state.testAgent;
      default:
        return {};
    }
  });


  const handleClick = (option) => {
    if (comp === "promptLibrary") {
      dispatch(setFilterChipPrompts(option))
    }
    else if (comp === "playbook") {
      dispatch(setFilterChipPlaybook(option))
    }
    else if (comp === "testAgent") {
      dispatch(setFilterChipTestAgent(option))
    };
  };

  return (
    <Box
      sx={{
        display: 'flex',
        gap: 0.375,
        flexWrap: 'wrap',
        padding: '0.375rem 0.75rem',
        marginTop: '1.6rem',
      }}
    >
      {filterChipOptions.map((option) => (
        <Chip
          key={option}
          label={option}
          onClick={() => handleClick(option)}
          variant={filterChip === option.toLowerCase() ? 'filled' : 'outlined'}
          color={filterChip === option.toLowerCase() ? 'primary' : 'default'}
          sx={{
            borderRadius: '0.85rem',
            fontWeight: filterChip === option.toLowerCase() ? 'bold' : 'normal',
            cursor: 'pointer',
            textTransform: 'none',
            userSelect: 'none',
            height: '1.6rem',
            fontSize: '0.7875rem',
            '& .MuiChip-label': {
              paddingLeft: '0.5rem',
              paddingRight: '0.5rem',
              fontSize: '0.7875rem',
            },

          }}
        />
      ))}
    </Box>
  );
}
