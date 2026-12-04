import React from 'react';
import { Modal, Box, Button } from '@mui/material';
import Radio from '@mui/material/Radio';
import RadioGroup from '@mui/material/RadioGroup';
import FormControlLabel from '@mui/material/FormControlLabel';
import FormControl from '@mui/material/FormControl';
import FormLabel from '@mui/material/FormLabel';
import '../../../css/Feedback.css';

const style = {
    position: 'absolute',
    top: '50%',
    left: '50%',
    transform: 'translate(-50%, -50%)',
    width: 400,
    bgcolor: 'background.paper',
    borderRadius: 2,
    boxShadow: 24,
    p: 2,
    outline: 'none',
    overflowY: 'auto',
};

export default function FeedbackV2({ open, handleClose }) {

    const [value, setValue] = React.useState('');
    const [comment, setComment] = React.useState('');

    const handleChange = (event) => {
        setValue(event.target.value);
    };

    const handleSubmit = () => {
        const feedbackData = {
            reason: value,
            comment: comment
        };
        handleClose(feedbackData);
        setValue('');
        setComment('')
    };

    return (
        <Modal open={open} onClose={handleClose}>
            <Box sx={style}>
                <div className='modal-title pb-2'>Share your Feedback</div>
                <div className='modal-sub-title pb-3'>Help us improve by sharing what went wrong in the output.</div>
                {/* radio button */}
                <FormControl className='pb-3'>
                    <RadioGroup
                        aria-labelledby="demo-controlled-radio-buttons-group"
                        name="controlled-radio-buttons-group"
                        value={value}
                        onChange={handleChange}
                    >
                        <FormControlLabel value="Incorrect response" label="Incorrect response" control={<Radio sx={{ p: '2px 10px' }} />} />
                        <FormControlLabel value="Content lacked clarity" label="Content lacked clarity" control={<Radio sx={{ p: '2px 10px' }} />} />
                        <FormControlLabel value="Irrelevant to the topic" label="Irrelevant to the topic" control={<Radio sx={{ p: '2px 10px' }} />} />
                        <FormControlLabel value="Others" label="Others" control={<Radio sx={{ p: '2px 10px' }} />} />
                    </RadioGroup>
                </FormControl>
                <div className='pb-3'>
                    <div className='modal-sub-title pb-2'>Additional Comments (optional)</div>
                    <textarea rows={4} className='form-control' placeholder='How could we improve this experience?' value={comment} onChange={(e) => setComment(e.target.value)}></textarea>
                </div>
                <div className='float-end'>
                    <Button variant="text" onClick={() => { handleClose(null); setValue(''); setComment('') }}>
                        Cancel
                    </Button>
                    <Button variant="contained" color="primary" onClick={handleSubmit} disabled={value == ''}>
                        Submit
                    </Button>
                </div>
            </Box>
        </Modal>
    );
}
