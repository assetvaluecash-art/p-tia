
import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import getUserDataFromLocalStorage from '../LocalStorage/localStorageService';


const getLocalStorageTokenDetails = () => {
    const data = getUserDataFromLocalStorage()
    const token = `Bearer ${data?.authToken}`
    return token
}



const baseURL = import.meta.env.VITE_STREAM_V2_API_BASE_URL;
const baseStreamUrl = import.meta.env.VITE_AGENT_STREAM_API_URL

export const fetchDropDownValues = createAsyncThunk(
    'testAgent/fetchDropDownValues',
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
export const jiraStatusUpdateFun = createAsyncThunk(
    'testAgent/jiraStatusUpdateFun',
    async (payload, { rejectWithValue }) => {
        try {
            const token = getLocalStorageTokenDetails();
            const response = await fetch(`${baseStreamUrl}/jira/status/update`, {
                method: 'POST',
                headers: {
                    Authorization: token,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(payload),
            });

            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.message || 'Failed to update Jira status');
            }

            const data = await response.json();
            console.log(data)
            return data;
        } catch (err) {
            return rejectWithValue(err.message || 'Something went wrong');
        }
    }
);



const testAgentSlice = createSlice({
    name: 'testAgent',
    initialState: {
        jiraStatusUpdate: '',
        showButtons: false,
        selectedTestAgentDetails: {},
        refreshCalled: false,
        showChat: false,
        data: null,
        loading: false,
        error: null,
        searchTerm: '',
        filterChip: 'all',
        filterDetails: {
            testingPhase: [],
            sortBy: 'Most Recent'
        },
        filterChipOptions: [],

        filterDetailsOptions: {
            testingPhaseOptions: [],
            sortByOptions: ['Most Recent',
                'Most Used',
            ]
            ,
        },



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
        setShowChat: (state, action) => {
            state.showChat = action.payload
        },
        setRefreshCalled: (state, action) => {
            state.refreshCalled = action.payload
        },
        setData: (state, action) => {
            state.data = action.payload
        },
        setSelectedTestAgentDetails: (state, action) => {
            state.selectedTestAgentDetails = action.payload
        },
        setShowButtons: (state, action) => {
            state.showButtons = action.payload
        },
        setJiraStatusUpdate: (state, action) => {
            state.jiraStatusUpdate = action.payload
        }


    },
    extraReducers: (builder) => {
        builder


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

                    case 'Persona': {
                        const options = [...values];

                        if (!options.includes('All')) {
                            options.unshift('All');
                        }



                        state.filterChipOptions = options;


                        break;
                    }
                    default:
                        break;
                }


            })

            .addCase(jiraStatusUpdateFun.fulfilled, (state, action) => {

                console.log(action.payload)
                state.jiraStatusUpdate = action.payload.message;
                state.showButtons = true





            })
            .addCase(jiraStatusUpdateFun.rejected, (state, action) => {


                state.jiraStatusUpdate = "Failed to Update"
                state.showButtons = true





            })










    },
});

export const { setSearchTerm, setFilterChip, setFilterDetails, setShowChat, setRefreshCalled, setData, setSelectedTestAgentDetails, setShowButtons, setJiraStatusUpdate } = testAgentSlice.actions;
export default testAgentSlice.reducer;



