
import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { convertResponse, isNewData } from './promptsLibraryFeatures';
import getUserDataFromLocalStorage from '../LocalStorage/localStorageService';


const baseURL = import.meta.env.VITE_STREAM_V2_API_BASE_URL;
const validateBaseURL = import.meta.env.VITE_STREAM_API_URL;


const getLocalStorageTokenDetails = () => {
  const data = getUserDataFromLocalStorage()
  const token = `Bearer ${data?.authToken}`
  return token
}

export const deletePromptById = createAsyncThunk(
  'promptsManager/deletePromptById',
  async (id, { rejectWithValue }) => {
    try {
      const token = getLocalStorageTokenDetails();

      const response = await fetch(`${baseURL}/ai-library/prompts/remove?id=${id}`, {
        method: 'DELETE',
        headers: {
          Authorization: token,
        },
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to delete prompt');
      }

      const data = await response.json();
      return data;
    } catch (err) {
      return rejectWithValue(err.message || 'Something went wrong');
    }
  }
);

export const createOrUpdatePrompt = createAsyncThunk(
  'promptsManager/createOrUpdatePrompt',
  async (payload, { rejectWithValue }) => {
    try {
      const token = getLocalStorageTokenDetails();
      const response = await fetch(`${baseURL}/ai-library/prompts/manage`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: token,
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to create/update prompt');
      }

      const data = await response.json();
      return data;
    } catch (err) {
      return rejectWithValue(err.message || 'Something went wrong');
    }
  }
);

export const fetchPrompts = createAsyncThunk(
  'promptsManager/fetchPrompts',
  async (_, { rejectWithValue }) => {
    try {
      const token = getLocalStorageTokenDetails();
      const response = await fetch(`${baseURL}/ai-library/prompts`, {
        method: 'GET',
        headers: {
          Authorization: token,
        },
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to fetch prompts');
      }

      const data = await response.json();
      const updatedData = isNewData(data);
      return updatedData;
    } catch (err) {
      return rejectWithValue(err.message || 'Something went wrong');
    }
  }
);

export const fetchDropDownValues = createAsyncThunk(
  'promptsManager/fetchDropDownValues',
  async (value, { rejectWithValue }) => {
    try {
      const token = getLocalStorageTokenDetails();
      const response = await fetch(`${baseURL}/platform/reference-data?key=${value}`, {
        method: 'GET',
        headers: {
          Authorization: token,
        },
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to fetch prompts');
      }

      const data = await response.json();

      return { key: value, data };
    } catch (err) {
      return rejectWithValue(err.message || 'Something went wrong');
    }
  }
);

export const createOrUpdatePromptTags = createAsyncThunk(
  'promptsManager/createOrUpdatePromptTags',
  async (payload, { rejectWithValue }) => {
    try {
      const token = getLocalStorageTokenDetails();
      const response = await fetch(`${baseURL}/ai-library/prompt-tags/manage`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: token,
        },
        body: JSON.stringify({
          promptId: payload.promptId,
          tags: payload.tags,
          gitPrompt: payload.gitPrompt,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to create/update prompt tags');
      }

      const data = await response.json();
      return data;
    } catch (err) {
      return rejectWithValue(err.message || 'Something went wrong');
    }
  }
);

export const validatePrompt = createAsyncThunk(
  'promptsManager/validatePrompt',
  async (payload) => {
    try {
      const token = getLocalStorageTokenDetails();
      const response = await fetch(`${validateBaseURL}/ai-library/prompts/validate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: token,
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to create/update prompt');
      }

      const data = await response.json();
      const result = convertResponse(data);
      return result;
    } catch (err) {
      console.log(err);

      const data = {
        showValidate: false,
        context: '',
        action: '',
        result: '',
        example: '',
        contextRes: '',
        actionRes: '',
        resultRes: '',
        exampleRes: '',
        contextNum: 0,
        actionNum: 0,
        resultNum: 0,
        exampleNum: 0,
        overallNum: 4

      };
      return data;
    }
  }
);









const promptsLibrarySlice = createSlice({
  name: 'promptsManager',
  initialState: {
    data: null,
    loading: false,
    error: null,
    searchTerm: '',
    filterChip: 'all',
    filterDetails: {
      testingType: [],
      testingPhase: [],
      sortBy: 'Most Recent'
    },
    filterChipOptions: [],

    filterDetailsOptions: {
      testingTypeOptions: [],
      testingPhaseOptions: [],
      sortByOptions: ['Most Recent',
        'Most Used',
      ]
      ,
    },
    isCreateModalOpen: {
      open: false,
      visibility: "",
      title: "",
      testingType: "",
      testingPhase: "",
      persona: "",
      desc: "",
      tags: [],
      heading: '',
      status: '',
      promptId: ''
    },
    isDeleteModalOpen: false,
    validateData: {
      showValidate: false, context: '', action: '', result: '', example: '', contextRes: '', actionRes: '', resultRes: '', exampleRes: '', contextNum: 0,
      actionNum: 0,
      resultNum: 0,
      exampleNum: 0,
      overallNum: 4
    }
  },
  reducers: {
    setSearchTerm: (state, action) => {
      state.searchTerm = action.payload.toLowerCase();
    },

    setFilterChip: (state, action) => {
      state.filterChip = action.payload.trim().toLowerCase();
    },

    setFilterDetails: (state, action) => {
      state.filterDetails = action.payload
    },
    setIsCreateModalOpen: (state, action) => {
      state.isCreateModalOpen = action.payload
      if (!action.payload.open) {
        state.validateData = {
          showValidate: false, context: '', action: '', result: '', example: '', contextRes: '', actionRes: '', resultRes: '', exampleRes: '', contextNum: 0,
          actionNum: 0,
          resultNum: 0,
          exampleNum: 0,
          overallNum: 4
        }
      }
    },
    setIsDeleteModalOpen: (state, action) => {
      state.isDeleteModalOpen = action.payload
    },
    setShowValidate: (state, action) => {
      state.validateData = { ...state.validateData, showValidate: action.payload }
    }

  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchPrompts.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchPrompts.fulfilled, (state, action) => {
        state.loading = false;
        state.data = action.payload;
      })
      .addCase(fetchPrompts.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
        state.data = [];
      })


      .addCase(createOrUpdatePrompt.fulfilled, (state) => {

        state.isCreateModalOpen = {
          open: false,
          visibility: "",
          title: "",
          testingType: "",
          testingPhase: "",
          persona: "",
          desc: "",
          tags: [],
          heading: '',
          status: '',
          promptId: ''
        }
      })

      .addCase(deletePromptById.fulfilled, (state) => {

        state.isDeleteModalOpen = false
      })


      .addCase(fetchDropDownValues.fulfilled, (state, action) => {

        const { key, data } = action.payload;


        const values = data.map(item => item.value);


        switch (key) {
          case 'TestingPhase': {
            const options = values.includes('All') ? values : [...values];
            state.filterDetailsOptions.testingPhaseOptions = options;
            if (!state.filterDetails.testingPhase.length)
              state.filterDetails.testingPhase = [...options]

            break;
          }
          case 'TestingType': {
            const options = values.includes('All') ? values : [...values];
            state.filterDetailsOptions.testingTypeOptions = options;
            if (!state.filterDetails.testingType.length)
              state.filterDetails.testingType = [...values]
            break;
          }
          case 'Persona': {
            const options = [...values];

            if (!options.includes('All')) {
              options.unshift('All');
            }

            if (!options.includes('My Prompts')) {
              options.push('My Prompts');
            }

            state.filterChipOptions = options;


            break;
          }
          default:
            break;
        }


      })





      .addCase(validatePrompt.fulfilled, (state, action) => {
        state.validateData = action.payload
      })
      .addCase(validatePrompt.rejected, (state, action) => {
        state.validateData = action.payload
      })



  },
});

export const { setSearchTerm, setFilterChip, setFilterDetails, setIsCreateModalOpen, setIsDeleteModalOpen, setShowValidate } = promptsLibrarySlice.actions;
export default promptsLibrarySlice.reducer;



