import React, { useState } from 'react';
import {
  Modal,
  Box,
  Typography,
  TextField,
  MenuItem,
  Button,
  IconButton,
  RadioGroup,
  FormControlLabel,
  Radio,
  FormLabel,
  FormHelperText,
  InputLabel,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { useDispatch, useSelector } from 'react-redux';
import { createOrUpdatePrompt, fetchPrompts, validatePrompt } from '../promptsLibrarySlice';
import {
  Accordion,
  AccordionSummary,
  AccordionDetails,

} from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { setShowValidate } from '../promptsLibrarySlice';
import CircularProgress from '@mui/material/CircularProgress';
import inforCircle from '../../../assets/infoCircle.svg'






const style = {
  position: 'absolute',
  top: '50%',
  left: '50%',
  transform: 'translate(-50%, -50%)',
  width: '45rem',
  maxWidth: '92vw',
  maxHeight: '90vh',
  bgcolor: 'background.paper',
  borderRadius: '0.725rem',
  boxShadow: 24,
  p: 3,
  outline: 'none',
  overflowY: 'auto',
  fontSize: '0.975rem',
  fontFamily: "'DM Sans', system-ui, sans-serif !important",
  '& *': { fontFamily: "'DM Sans', system-ui, sans-serif !important" },
  '&::-webkit-scrollbar': {
    width: 0,
    height: 0,
  },
  scrollbarWidth: 'none',
};






export default function SavePromptModal({
  open,
  onClose,
  visibility: propVisibility = 'private',
  title: propTitle = '',
  testingType: propTestingType = '',
  testingPhase: propTestingPhase = '',
  persona: propPersona = '',
  desc: propDesc = '',
  tags: propTags = [],
  heading,
  promptId

}) {
  const [visibility, setVisibility] = useState(propVisibility);
  const [title, setTitle] = useState(propTitle);
  const [testingType, setTestingType] = useState(propTestingType);
  const [testingPhase, setTestingPhase] = useState(propTestingPhase);
  const [persona, setPersonas] = useState(propPersona);
  const [desc, setDesc] = useState(propDesc);
  const [tags, setTags] = useState(propTags);
  const [loading, setLoading] = useState(false);
  const maxTags = 2;
  const [editingIndex, setEditingIndex] = React.useState(null);
  const [inputValue, setInputValue] = React.useState('');
  const [submitted, setSubmitted] = useState(false);

  const validateDetails = async () => {
    const payload = {
      title: title,
      testingType: testingType,
      testingPhase: testingPhase,
      persona: persona,
      description: desc,
      visibility: visibility,
      tags: tags.filter(tag => tag && tag.trim() !== ""),

    };


    setLoading(true);
    try {
      await dispatch(validatePrompt(payload));

    } catch (error) {
      console.error('Validation failed', error);
    } finally {
      setLoading(false);
    }
  };

  React.useEffect(() => {
    setVisibility(propVisibility || 'private');
    setTitle(propTitle || '');
    setTestingType(propTestingType || '');
    setTestingPhase(propTestingPhase || '');
    setPersonas(propPersona || '');
    setDesc(propDesc || '');
    setTags(propTags || []);
  }, [
    propVisibility,
    propTitle,
    propTestingType,
    propTestingPhase,
    propPersona,
    propDesc,
    propTags,
  ]);



  const dispatch = useDispatch();
  const { filterDetailsOptions, validateData } = useSelector((state) => state.promptsManager);
  const { context, action, result, example, contextRes, actionRes, resultRes, exampleRes, showValidate,
    contextNum, actionNum, resultNum, exampleNum, overallNum
  } = validateData
  const { testingPhaseOptions, testingTypeOptions } = filterDetailsOptions;
  const { filterChipOptions } = useSelector((state) => state.promptsManager);



  const resetStates = () => {
    setVisibility('private');
    setTitle('')
    setTestingType('')
    setTestingPhase('')
    setPersonas('')
    setDesc('')
    setTags([])

  }








  const isFormValid = (formData) => {
    const {
      title,
      testingType,
      testingPhase,
      persona,
      desc,
      visibility,
      tags,
      status
    } = formData;

    return (
      title.trim() !== '' &&
      testingType.trim() !== '' &&
      testingPhase.trim() !== '' &&
      persona.trim() !== '' &&
      desc.trim() !== '' &&
      tags.length > 0
    );
  };



  const saveDetails = () => {
    setSubmitted(true);
    const payload = {
      title: title,
      testingType: testingType,
      testingPhase: testingPhase,
      persona: persona,
      desc: desc,
      visibility: visibility,
      tags: tags.filter(tag => tag && tag.trim() !== ""),
      status: 'Active',
      ...(heading === "Edit Preset" && { Promptid: promptId })
    };
    if (!isFormValid(payload)) {
      return;
    } else {
      handleSubmit(payload)
      setSubmitted(false);
    }
  }





  const handleSubmit = async (payload) => {
    try {
      const resultAction = await dispatch(createOrUpdatePrompt(payload));

      if (createOrUpdatePrompt.fulfilled.match(resultAction)) {
        dispatch(fetchPrompts())
        resetStates()

      } else {

        console.error('Failed to create or update prompt');
      }
    } catch (error) {
      console.error('Error during prompt creation:', error);
    }
  };

  const handleClose = () => {
    dispatch(setShowValidate(false))
    setSubmitted(false)
    dispatch(onClose({
      open: false,
      visibility: "",
      title: "",
      testingType: "",
      testingPhase: "",
      persona: "",
      desc: "",
      tags: [],
      heading: ''
    }))
  }

  const getColorFromNumber = (num) => {

    const clamped = Math.min(Math.max(num, 1), 5);

    const normalized = (clamped - 1) / 4;


    const red = Math.round(255 * (1 - normalized));
    const green = Math.round(255 * normalized);

    return { red, green };
  };

  const getRGBAColor = (num, alpha = 1) => {
    const { red, green } = getColorFromNumber(num);
    return `rgba(${red}, ${green}, 0, ${alpha})`;
  };

  return (
    <Modal open={open} onClose={(event, reason) => {
      if (loading) return;
      handleClose(event, reason);
    }} aria-labelledby="save-prompt-title">
      <Box sx={style} >

        <Box className="d-flex justify-content-between align-items-center mb-2">
          <Typography
            id="save-prompt-title"
            component="h2"
            sx={{ fontSize: '1rem', fontWeight: 700 }}
          >
            {heading}
          </Typography>
          <IconButton onClick={(event, reason) => {
            if (loading) return;
            handleClose(event, reason);
          }} aria-label="close">
            <CloseIcon />
          </IconButton>
        </Box>


        <Box component="form" noValidate autoComplete="off" className="mb-2">

          <InputLabel htmlFor="title-input" sx={{ mb: 0.75, fontWeight: 'bold', fontSize: '0.975rem' }}>
            Title *
          </InputLabel>
          <TextField
            id="title-input"
            fullWidth
            required
            variant="outlined"
            size="small"
            className="mb-2"
            value={title}
            error={submitted && title.trim() === ''}
            helperText={submitted && title.trim() === '' ? 'Title is required.' : ''}
            FormHelperTextProps={{
              sx: {
                marginLeft: 0,
                fontSize: '0.7875rem',
              },
            }}
            onChange={(e) => setTitle(e.target.value)}
            sx={{
              '& .MuiInputBase-input': { fontSize: '0.975rem' },
            }}
          />


          <Box className="d-flex gap-2 mb-2">
            <Box sx={{ flex: 1 }}>
              <InputLabel htmlFor="testing-type-select" sx={{ mb: 0.75, fontWeight: 'bold', fontSize: '0.975rem' }}>
                Testing Type *
              </InputLabel>
              <TextField
                id="testing-type-select"
                select
                defaultValue={testingType}
                size="small"
                fullWidth
                value={testingType}
                error={submitted && testingType.trim() === ''}
                helperText={submitted && testingType.trim() === '' ? 'Testing Type is required.' : ''}
                FormHelperTextProps={{
                  sx: {
                    marginLeft: 0,
                    fontSize: '0.7875rem',
                  },
                }}
                onChange={(event) => setTestingType(event.target.value)}
                sx={{
                  '& .MuiInputBase-input': { fontSize: '0.975rem' },
                }}
              >
                {testingTypeOptions.map((type) => (
                  <MenuItem key={type} value={type} sx={{ fontSize: '0.975rem' }}>
                    {type}
                  </MenuItem>
                ))}
              </TextField>
            </Box>

            <Box sx={{ flex: 1 }}>
              <InputLabel htmlFor="testing-phase-select" sx={{ mb: 0.75, fontWeight: 'bold', fontSize: '0.975rem' }}>
                Testing Phase *
              </InputLabel>
              <TextField
                id="testing-phase-select"
                select
                defaultValue={testingPhase}
                size="small"
                fullWidth
                value={testingPhase}
                error={submitted && testingPhase.trim() === ''}
                helperText={submitted && testingPhase.trim() === '' ? 'Testing Phase is required.' : ''}
                FormHelperTextProps={{
                  sx: {
                    marginLeft: 0,
                    fontSize: '0.7875rem',
                  },
                }}
                onChange={(event) => setTestingPhase(event.target.value)}
                sx={{
                  '& .MuiInputBase-input': { fontSize: '0.975rem' },
                }}
              >
                {testingPhaseOptions.map((phase) => (
                  <MenuItem key={phase} value={phase} sx={{ fontSize: '0.975rem' }}>
                    {phase}
                  </MenuItem>
                ))}
              </TextField>
            </Box>
          </Box>


          <Box className="d-flex gap-2 mb-2">
            <Box sx={{ flex: 1 }}>
              <InputLabel htmlFor="persona-select" sx={{ mb: 0.75, fontWeight: 'bold', fontSize: '0.975rem' }}>
                Persona *
              </InputLabel>
              <TextField
                id="persona-select"
                select
                defaultValue={persona}
                size="small"
                fullWidth
                value={persona}
                error={submitted && persona.trim() === ''}
                helperText={submitted && persona.trim() === '' ? 'Persona is required.' : ''}
                FormHelperTextProps={{
                  sx: {
                    marginLeft: 0,
                    fontSize: '0.7875rem',
                  },
                }}
                onChange={(e) => setPersonas(e.target.value)}
                sx={{
                  '& .MuiInputBase-input': { fontSize: '0.975rem' },
                }}
              >
                {filterChipOptions
                  .filter((persona) => persona !== "All")
                  .map((persona) => (
                    <MenuItem key={persona} value={persona} sx={{ fontSize: '0.975rem' }}>
                      {persona}
                    </MenuItem>
                  ))}

              </TextField>
            </Box>
            <Box sx={{ flex: 1 }}>
              <InputLabel htmlFor="tags-select" sx={{ mb: 0.75, fontWeight: 'bold', fontSize: '0.975rem' }}>
                Tags *
              </InputLabel>
              <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                {[...Array(maxTags)].map((_, index) => {
                  if (editingIndex === index) {
                    return (
                      <TextField
                        key={index}
                        size="small"
                        value={inputValue}
                        onChange={(e) => setInputValue(e.target.value)}

                        onBlur={() => {
                          const trimmed = inputValue.trim();
                          let newTags = [...tags];

                          if (trimmed) {
                            if (editingIndex !== null && editingIndex >= 0 && editingIndex < newTags.length) {

                              newTags[editingIndex] = trimmed;
                            } else {

                              newTags.push(trimmed);
                            }
                          } else {

                            if (editingIndex !== null && editingIndex >= 0 && editingIndex < newTags.length) {
                              newTags[editingIndex] = "";
                            } else {
                              newTags.push("");
                            }
                          }


                          if (newTags.length > 2) {
                            newTags = newTags.slice(0, 2);
                          }


                          setTags(newTags);
                          setEditingIndex(null);
                          setInputValue('');
                        }}





                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            e.target.blur();
                          }
                          if (e.key === 'Escape') {
                            setEditingIndex(null);
                            setInputValue('');
                          }
                        }}
                        autoFocus
                        sx={{ width: '5.625rem', color: '#ddd', fontSize: '0.975rem' }}
                        placeholder="Enter tag"
                      />
                    );
                  }

                  return tags[index] ? (
                    <Button
                      key={index}
                      variant="outlined"
                      sx={{
                        borderRadius: '0.85rem !important',
                        textTransform: 'none',
                        width: '5.625rem',
                        minHeight: '2rem',
                        fontSize: '0.7875rem',
                        color: 'black',
                        backgroundColor: '#f5f5f5',
                        borderColor: '#ccc',
                        border: 'none',
                        '&:hover': {
                          backgroundColor: '#e0e0e0',
                          borderColor: '#999',
                        },
                      }}
                      onClick={() => {
                        setEditingIndex(index);
                        setInputValue(tags[index]);
                      }}
                    >
                      {tags[index]}
                    </Button>
                  ) : (
                    <Button
                      key={index}
                      variant="outlined"
                      sx={{
                        borderRadius: '0.85rem !important',
                        textTransform: 'none',
                        width: '5.625rem',
                        minHeight: '2rem',
                        fontSize: '0.7875rem',
                        color: 'black',
                        backgroundColor: '#f5f5f5',
                        borderColor: '#ccc',
                        border: 'none',
                        '&:hover': {
                          backgroundColor: '#e0e0e0',
                          borderColor: '#999',
                        },
                      }}
                      onClick={() => {
                        setEditingIndex(index);
                        setInputValue('');
                      }}
                    >
                      + Add Tag
                    </Button>
                  );

                })}
              </Box>

              {submitted && tags.filter(tag => tag.trim() !== '').length === 0 && (
                <Box sx={{ color: '#d32f2f', fontSize: '0.7875rem', mt: 0.5 }}>
                  Please add at least one tag.
                </Box>
              )}


            </Box>
          </Box>


          <InputLabel htmlFor="prompt-description" sx={{ mb: 0.75, fontWeight: 'bold', fontSize: '0.975rem' }}>
            Prompt Description *
          </InputLabel>
          <TextField
            id="prompt-description"
            multiline
            rows={5}
            fullWidth
            variant="outlined"
            defaultValue={desc}
            error={submitted && desc.trim() === ''}
            helperText={submitted && desc.trim() === '' ? 'Prompt Description is required.' : ''}
            FormHelperTextProps={{
              sx: {
                marginLeft: 0,
                fontSize: '0.7875rem',
              },
            }}
            required
            className="mb-2"
            onChange={(e) => setDesc(e.target.value)}
            sx={{
              '& .MuiInputBase-input': { fontSize: '0.9125rem' },
            }}
          />
        </Box>




        {showValidate && <Accordion
          className="mb-2 border rounded"
          defaultExpanded
          disableGutters
          elevation={0}
          square={false}
          sx={{
            '&:before': {
              display: 'none',
            },
            borderColor: '#ddd',
          }}
        >
          <AccordionSummary
            expandIcon={<ExpandMoreIcon />}
            aria-controls="care-content"
            id="care-header"
          >
            <Typography variant="subtitle1" sx={{ fontWeight: 'bold', fontSize: '1rem' }}>
              CARE Suggestions (Optional)

            </Typography>

          </AccordionSummary>
          <AccordionDetails>
            <Typography variant="body2" color="text.secondary" mb={0.75} sx={{ fontSize: '0.9125rem' }} >

              Based on the CARE Framework: Clarity, Accountability, Robustness, Ethics.
              Add details for clarity, or ignore  and save as-is

            </Typography>
            <Box className="d-flex justify-content-between align-items-center mb-1 pt-3">
              <Typography variant="body2" sx={{ fontWeight: 'bold', fontSize: '0.9125rem' }}>Clarity</Typography>
              <Typography
                variant="caption"
                style={{
                  color: getRGBAColor(contextNum, 1),
                  backgroundColor: getRGBAColor(contextNum, 0.3),
                  padding: '0.125rem 0.375rem',
                  borderRadius: '0.475rem',
                  display: 'inline-block',
                  fontSize: '0.7875rem',
                }}
              >
                {contextRes}
              </Typography>
            </Box>
            <Typography variant="body2" color="text.secondary" mb={0.75} sx={{ fontSize: '0.9125rem', borderBottom: '0.0625rem solid #e3e6e8', paddingBottom: '3%' }}>
              {context}
            </Typography>


            <Box className="d-flex justify-content-between align-items-center mb-1">
              <Typography variant="body2" sx={{ fontWeight: 'bold', fontSize: '0.9125rem' }}>Accountability</Typography>

              <Typography
                variant="caption"
                style={{
                  color: getRGBAColor(actionNum, 1),
                  backgroundColor: getRGBAColor(actionNum, 0.3),
                  padding: '0.125rem 0.375rem',
                  borderRadius: '0.475rem',
                  display: 'inline-block',
                  fontSize: '0.7875rem',
                }}
              >
                {actionRes}
              </Typography>
            </Box>
            <Typography variant="body2" color="text.secondary" mb={0.75} sx={{ fontSize: '0.9125rem', borderBottom: '0.0625rem solid #e3e6e8', paddingBottom: '3%' }}>
              {action}
            </Typography>


            <Box className="d-flex justify-content-between align-items-center mb-1">
              <Typography variant="body2" sx={{ fontWeight: 'bold', fontSize: '0.9125rem' }}>Robustness</Typography>
              <Typography
                variant="caption"
                style={{
                  color: getRGBAColor(resultNum, 1),
                  backgroundColor: getRGBAColor(resultNum, 0.3),
                  padding: '0.125rem 0.375rem',
                  borderRadius: '0.475rem',
                  display: 'inline-block',
                  fontSize: '0.7875rem',
                }}
              >
                {resultRes}
              </Typography>
            </Box>
            <Typography variant="body2" color="text.secondary" mb={0.75} sx={{ fontSize: '0.9125rem', borderBottom: '0.0625rem solid #e3e6e8', paddingBottom: '3%' }} >
              {result}
            </Typography>


            <Box className="d-flex justify-content-between align-items-center">
              <Typography variant="body2" sx={{ fontWeight: 'bold', fontSize: '0.9125rem' }}>Ethics</Typography>
              <Typography
                variant="caption"
                style={{
                  color: getRGBAColor(exampleNum, 1),
                  backgroundColor: getRGBAColor(exampleNum, 0.3),
                  padding: '0.125rem 0.375rem',
                  borderRadius: '0.475rem',
                  display: 'inline-block',
                  fontSize: '0.7875rem',
                }}
              >
                {exampleRes}
              </Typography>
            </Box>
            <Typography variant="body2" color="text.secondary" sx={{ fontSize: '0.9125rem' }} >
              {example}
            </Typography>
          </AccordionDetails>
        </Accordion>}





        <Box sx={{ mb: 2.25, mt: 2.25 }}>
          <FormLabel component="legend" sx={{ fontWeight: 'bold', lineHeight: 0, fontSize: '0.975rem' }}>
            Visibility *
          </FormLabel>
          <RadioGroup
            row
            value={visibility}
            onChange={(e) => setVisibility(e.target.value)}
            aria-label="visibility"
            name="visibility"
          >
            <FormControlLabel
              value="private"
              control={
                <Radio
                  sx={{
                    color: '#214E8F',

                    '&.Mui-checked': {
                      color: '#214E8F',
                    },
                  }}
                />
              }

              label="Private"
              sx={{ '& .MuiFormControlLabel-label': { fontSize: '0.975rem' } }}
            />
            <FormControlLabel
              value="public"
              control={
                <Radio
                  sx={{
                    color: '#214E8F',
                    '&.Mui-checked': {
                      color: '#214E8F',
                    },
                  }}
                />
              }
              label="Public"
              sx={{ '& .MuiFormControlLabel-label': { fontSize: '0.975rem' } }}
            />
          </RadioGroup>

          <FormHelperText sx={{ fontSize: '0.7875rem' }}>
            Only you can view & use this prompt.
            <br />
            <img className='toolsIcon cursor-pointer ' style={{ width: '1rem', height: '1rem', marginRight: '0.375rem' }} src={inforCircle} />

            Switching to Public makes it visible to everyone.
          </FormHelperText>
        </Box>


        <Box className="d-flex justify-content-end gap-2">
          <Button variant="text" onClick={(event, reason) => {
            if (loading) return;
            handleClose(event, reason);
          }} disabled={loading}
            sx={{ textTransform: 'none', color: 'black', fontSize: '0.975rem' }}>
            Cancel
          </Button>
          <Button
            variant="outlined"
            color="primary"
            onClick={validateDetails}
            disabled={loading}
            startIcon={loading ? <CircularProgress size="1.225rem" sx={{ width: '1.225rem', height: '1.225rem' }} /> : null}
            sx={{ borderRadius: '0.85rem !important', textTransform: 'none', fontSize: '0.975rem' }}
          >
            Validate
          </Button>
          <Button
            variant="contained"
            color="primary"
            onClick={saveDetails}
            disabled={loading || (overallNum != null && overallNum < 4)}

            sx={{ borderRadius: '0.85rem !important', textTransform: 'none', fontSize: '0.975rem' }}
          >
            {heading === 'Save To My Prompts' ? 'Save as a Copy' : 'Save'}
          </Button>

        </Box>

      </Box>
    </Modal >
  );
}
