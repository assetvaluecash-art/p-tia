import React, { useState } from 'react';
import { Box, Typography, InputBase, Paper, Button } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import { useDispatch, useSelector } from 'react-redux';

import {
  setSearchTerm as setSearchTermPrompts,
  setFilterChip as setFilterChipPrompts,
  setFilterDetails as setFilterDetailsPrompts,
  fetchPrompts
} from './promptsLibrarySlice';

import {
  setSearchTerm as setSearchTermPlaybook,
  setFilterChip as setFilterChipPlaybook,
  setFilterDetails as setFilterDetailsPlaybook,
  fetchGitRepoData
} from '../QE Playbook/qeplaybookSlice';


import {
  setSearchTerm as setSearchTermTestAgent,
  setFilterChip as setFilterChipTestAgent,
  setFilterDetails as setFilterDetailsTestAgent,
  setRefreshCalled
}
  from '../Test Agent/testAgentSlice'

export default function AllPromptsSearch({ comp }) {
  const title = {
    promptLibrary: "All Presets",
    playbook: 'Playbook',
    testAgent: 'All Agents'
  };


  const { filterDetailsOptions, searchTerm } = useSelector((state) => {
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

  const [focused, setFocused] = useState(false);
  const showSearchIcon = !focused && (!searchTerm || searchTerm.length === 0);

  const dispatch = useDispatch();


  const { testingPhaseOptions = [], testingTypeOptions = [], sortByOptions = [] } = filterDetailsOptions || {};


  const handleChange = (e) => {
    if (comp === 'promptLibrary') {
      dispatch(setSearchTermPrompts(e.target.value));
    } else if (comp === 'playbook') {
      dispatch(setSearchTermPlaybook(e.target.value));
    }
    else if (comp === 'testAgent') {
      dispatch(setSearchTermTestAgent(e.target.value));
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
  };

  const handleDragOver = (e) => {
    e.preventDefault();
  };

  const refreshData = () => {
    if (comp === 'promptLibrary') {
      dispatch(setSearchTermPrompts(''));
      dispatch(setFilterChipPrompts('all'));
      dispatch(setFilterDetailsPrompts({
        testingType: [...testingTypeOptions],
        testingPhase: [...testingPhaseOptions],
        sortBy: sortByOptions?.[0] || 'Most Recent',
      }));
      dispatch(fetchPrompts());
    } else if (comp === 'playbook') {
      dispatch(setSearchTermPlaybook(''));
      dispatch(setFilterChipPlaybook('all'));
      dispatch(setFilterDetailsPlaybook({
        testingPhase: [...testingPhaseOptions],
        sortBy: sortByOptions?.[0] || 'Most Recent',
      }));
      dispatch(fetchGitRepoData())

    }
    else if (comp === 'testAgent') {
      dispatch(setSearchTermTestAgent(''));
      dispatch(setFilterChipTestAgent('all'));
      dispatch(setFilterDetailsTestAgent({
        testingPhase: [...testingPhaseOptions],
        sortBy: sortByOptions?.[0] || 'Most Recent',
      }));
      dispatch(setRefreshCalled(true))


    }
  };

  return (
    <Box
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 1.5,
        padding: '0.375rem 0.5rem',
        maxWidth: '84vw',
        width: '100%',
      }}
    >
      <Typography variant="h6" sx={{ fontWeight: 400, fontSize: '1.125rem' }}>
        {title[comp]}
      </Typography>

      <Box sx={{ flexGrow: 1 }}>
        <Paper
          component="form"
          sx={{
            p: '0.09375rem 0.375rem',
            display: 'flex',
            alignItems: 'center',
            width: '60%',
            borderRadius: '0.9375rem',
            border: '0.0625rem solid #ccc',
            boxShadow: 'none',
            backgroundColor: '#fff',
            minHeight: '2rem',
          }}
          elevation={0}
        >
          {showSearchIcon && <SearchIcon sx={{ color: '#888', mr: 0.75, fontSize: '1.25rem' }} />}
          <InputBase
            onDrop={handleDrop}
            onDragOver={handleDragOver}
            placeholder=""
            inputProps={{ 'aria-label': 'search' }}
            sx={{ flex: 1, fontSize: '0.65625rem' }}
            value={searchTerm || ''}
            onChange={handleChange}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
              }
            }}
          />
        </Paper>
      </Box>

      <Box>
        <Button
          variant="outlined"
          onClick={refreshData}
          disabled={false}
          sx={{
            borderRadius: '6.25rem !important',
            textTransform: 'none',
            border: '0.0625rem solid #bdbdbd',
            color: 'rgba(0, 0, 0, 0.87)',
            fontSize: '0.875rem',
            '&:hover': {
              backgroundColor: 'rgba(0, 0, 0, 0.04)',
            },
          }}
        >
          Refresh
        </Button>
      </Box>
    </Box>
  );
}
