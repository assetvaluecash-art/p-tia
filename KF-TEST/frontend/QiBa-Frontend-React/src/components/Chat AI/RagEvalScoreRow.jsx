import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import LinearProgress from '@mui/material/LinearProgress';



const getUTCtime = (ts) => {
    const date = new Date(ts);

    const utcFormatted = `${date.getUTCFullYear()}-${String(
        date.getUTCMonth() + 1
    ).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')} ` +
        `${String(date.getUTCHours()).padStart(2, '0')}:${String(
            date.getUTCMinutes()
        ).padStart(2, '0')}:${String(date.getUTCSeconds()).padStart(2, '0')} UTC`;

    return utcFormatted

}
const getScoreColor = (value) => {
    if (value < 0.5) return '#F44336';
    if (value < 0.85) return '#FFC107';
    return '#4CAF50';
};

const safeNumber = (val) => {
    if (val === null || val === undefined) return 0;
    return Number(val);
};

const ScoreRow = ({ label, value }) => {
    const numValue = safeNumber(value);
    const color = getScoreColor(numValue);

    return (
        <Box sx={{ mb: 1 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.3 }}>
                <Typography fontSize={12}>{label}</Typography>
                <Typography fontSize={12} fontWeight={600}>
                    {numValue.toFixed(2)}
                </Typography>
            </Box>

            <LinearProgress
                variant="determinate"
                value={numValue * 100}
                sx={{
                    height: 6,
                    borderRadius: 4,
                    backgroundColor: 'rgba(33,78,143,0.12)',
                    '& .MuiLinearProgress-bar': {
                        backgroundColor: color,
                    },
                }}
            />
        </Box>
    );
};


export default function RagEvalScoreRow({ evalData }) {
    if (!evalData) return null;

    return (
        <Box
            sx={{
                width: 260,
                p: 1.5,
                background: 'linear-gradient(to top, #eef3fd, #f9f3fb)',
                borderRadius: 2,
                boxShadow: '0px 4px 12px rgba(154,174,209,0.25)',
                border: '1px solid rgba(154,174,209,0.25)',
                color: '#000'
            }}
        >
            <Typography
                fontSize={13}
                fontWeight={700}
                mb={1}

            >
                Pulse Evals
            </Typography>

            <ScoreRow label="Faithfulness" value={evalData.faithfulness_score} />
            <ScoreRow label="Relevancy" value={evalData.relevancy_score} />
            {/* <ScoreRow label="RAGAS Faithfulness" value={evalData.ragas_faithfulness} />
            <ScoreRow label="RAGAS Answer Relevancy" value={evalData.ragas_answer_relevancy} /> */}
            <ScoreRow
                label="Context Precision"
                value={evalData.ragas_context_precision}
            />
            <ScoreRow label="Context Recall" value={evalData.ragas_context_recall} />

            <Box
                sx={{
                    mt: 1,
                    pt: 0.8,
                    borderTop: '1px solid rgba(33,78,143,0.2)',
                }}
            >
                <Box display="flex" justifyContent="space-between">
                    <Typography
                        fontSize={12}
                        fontWeight={700}

                    >
                        Overall Score
                    </Typography>

                    <Typography
                        fontSize={12}
                        fontWeight={800}
                        sx={{ color: '#1a1a1a' }}
                    >
                        {safeNumber(evalData.overall_score).toFixed(3)}
                    </Typography>
                </Box>

                <Typography
                    fontSize={10}
                    sx={{
                        opacity: 0.7,
                        mt: 0.4,
                        color: '#4a4a4a',
                    }}
                >
                    Context: {evalData.context_count} {getUTCtime(evalData.timestamp)}
                </Typography>
            </Box>
        </Box>
    );
}
