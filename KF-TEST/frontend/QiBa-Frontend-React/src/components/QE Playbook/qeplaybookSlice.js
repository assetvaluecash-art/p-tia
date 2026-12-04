
import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import getUserDataFromLocalStorage from '../LocalStorage/localStorageService';


const getLocalStorageTokenDetails = () => {
    const data = getUserDataFromLocalStorage()
    const token = `Bearer ${data?.authToken}`
    return token
}



const baseURL = import.meta.env.VITE_STREAM_V2_API_BASE_URL;

export const fetchDropDownValues = createAsyncThunk(
    'QEplaybook/fetchDropDownValues',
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


export const fetchGitRepoData = createAsyncThunk(
    'QEplaybook/fetchGitRepoData',
    async (_, { rejectWithValue }) => {
        try {
            const token = getLocalStorageTokenDetails();

            const response = await fetch(`${baseURL}/developer/repository-insights`, {
                method: 'GET',
                headers: {
                    Authorization: token,
                },
            });

            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.message || 'Failed to fetch Git repo data');
            }

            const data = await response.json();

            return data;
        } catch (err) {
            return rejectWithValue(err.message || 'Something went wrong');
        }
    }
);










const qeplaybookSlice = createSlice({
    name: 'QEplaybook',
    initialState: {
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

            .addCase(fetchGitRepoData.pending, (state) => {
                state.loading = true;
                state.error = null;
            })
            .addCase(fetchGitRepoData.fulfilled, (state, action) => {
                state.loading = false;
                state.data = action.payload;
            })
            .addCase(fetchGitRepoData.rejected, (state, action) => {
                state.loading = false;
                state.error = action.payload || 'Failed to fetch Git repo data';
                state.data = []
            });







    },
});

export const { setSearchTerm, setFilterChip, setFilterDetails } = qeplaybookSlice.actions;
export default qeplaybookSlice.reducer;



