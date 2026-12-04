import React from 'react';

const DataDisplay = ({ type, details, heading }) => {
    const renderDefaultTable = () => (
        Array.isArray(details) && details.length > 0 ? (
            <table className='table upliftedTable'>
                <thead>
                    <tr>
                        {Object.keys(details[0]).map((col, idx) => (
                            <th scope="col" style={{ textTransform: 'capitalize' }} key={idx}>{col}</th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {details.map((row, idx) => (
                        <tr key={idx}>
                            {Object.keys(details[0]).map((col, i) => (
                                <td key={i}>{row[col]}</td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
        ) : (
            <div>No table data available</div>
        )
    );

    const renderTraceTable = () => {
        if (!Array.isArray(details) || details.length === 0) {
            return <div>No trace table data available</div>;
        }

        const columnsSet = new Set();
        details.forEach(row => {
            Object.keys(row).forEach(key => columnsSet.add(key));
        });
        const columns = Array.from(columnsSet);

        const sortedDetails = [...details].sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));

        const formatTimestamp = (timestamp) => {
            if (!timestamp) return '';
            const date = new Date(timestamp);
            if (isNaN(date)) return timestamp;
            const pad = (n) => n.toString().padStart(2, '0');
            const day = pad(date.getDate());
            const month = pad(date.getMonth() + 1);
            const year = date.getFullYear();
            const hours = pad(date.getHours());
            const minutes = pad(date.getMinutes());
            const seconds = pad(date.getSeconds());
            return `${day}-${month}-${year} ${hours}:${minutes}:${seconds}`;
        };

        return (
            <table className="table" style={{ borderCollapse: 'collapse', width: '100%' }}>
                <thead>
                    <tr>
                        <th style={{ border: '1px solid black', padding: '8px', whiteSpace: 'nowrap' }}>S.No</th>
                        {columns.map((col, idx) => (
                            <th
                                key={idx}
                                style={{ border: '1px solid black', padding: '8px', textTransform: 'capitalize', whiteSpace: 'nowrap' }}
                            >
                                {col}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {sortedDetails.length > 0 ? sortedDetails.map((row, idx) => (
                        <tr key={idx}>
                            <td style={{ border: '1px solid black', padding: '8px' }}>{idx + 1}</td>
                            {columns.map((col, i) => (
                                <td
                                    key={i}
                                    style={{ border: '1px solid black', padding: '8px', whiteSpace: col === 'thought' || col === 'observation' ? 'pre-wrap' : 'normal' }}
                                >
                                    {col === 'timestamp' ? formatTimestamp(row[col]) : (row[col] || '')}
                                </td>
                            ))}
                        </tr>
                    )) : (
                        <tr>
                            <td colSpan={columns.length + 1} style={{ border: '1px solid black', padding: '8px' }}>
                                No trace table data available
                            </td>
                        </tr>
                    )}
                </tbody>
            </table>
        );
    };


    return (
        <div>
            <div className="title mb-2">{heading}</div>

            {!details ? (
                <div>No data provided</div>
            ) : type === 'table' ? (
                renderDefaultTable()
            ) : type === 'list' ? (
                <ul>
                    {details
                        .filter(item => typeof item === "string" && item.trim() !== "")
                        .map((item, idx) => (
                            <li key={idx}>{item}</li>
                        ))}
                </ul>
            ) : type === 'trace table' ? (
                renderTraceTable()
            ) : type === 'string' ?
                <>

                    <div className='value  mb-2'>
                        {details}
                    </div>
                </>

                : (
                    <div>Unsupported type</div>
                )}
        </div>
    );
};

export default DataDisplay;
