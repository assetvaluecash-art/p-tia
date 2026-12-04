import React, { useEffect, useState } from 'react';
import { DataGrid } from '@mui/x-data-grid';
import { Box, Typography, Button } from '@mui/material';

export default function TableStep({
    label,
    heading,
    columns,
    rows,
    buttonLabel,
    onButtonClick,
    showCheck,
    hideButton = false,
    downloadAll = true,
    containerStyle = { marginTop: '5rem', padding: '1rem' },
    boxSx = { backgroundColor: '#fff', boxShadow: '0 2px 6px rgba(0,0,0,0.08)', mt: 2 }
}) {
    const [selectedRows, setSelectedRows] = useState([]);



    const handleSelectionChange = (selectionModel) => {


        if (selectionModel && typeof selectionModel === "object") {
            const { type, ids } = selectionModel;

            if (type === "include") {

                const selectedIds = Array.from(ids).map(String);
                const selectedData = rows.filter(row =>
                    selectedIds.includes(String(row.id))
                );
                setSelectedRows(selectedData);
                return;
            }

            if (type === "exclude") {
                const excludedIds = Array.from(ids).map(String);
                if (excludedIds.length === 0) {

                    setSelectedRows(rows);
                    return;
                } else {

                    const selectedData = rows.filter(
                        row => !excludedIds.includes(String(row.id))
                    );
                    setSelectedRows(selectedData);
                    return;
                }
            }
        }


        setSelectedRows([]);
    };

    const handleDownloadExcel = () => {
        let dataToDownload = rows;

        if (!downloadAll) {
            if (selectedRows.length === 0) {
                alert('Please select rows to download');
                return;
            }
            dataToDownload = selectedRows;
        }

        if (!dataToDownload || dataToDownload.length === 0) {

            return;
        }


        let table = '<table border="1"><tr>';
        columns.forEach(col => {
            table += `<th style="background-color:#f0f0f0;text-align:center;">${col.headerName}</th>`;
        });
        table += '</tr>';

        dataToDownload.forEach(row => {
            table += '<tr>';
            columns.forEach(col => {
                const value = row[col.field] ?? '';
                table += `<td style="text-align:center;">${value}</td>`;
            });
            table += '</tr>';
        });

        table += '</table>';


        const excelFile = `
            <html xmlns:o="urn:schemas-microsoft-com:office:office"
                  xmlns:x="urn:schemas-microsoft-com:office:excel"
                  xmlns="http://www.w3.org/TR/REC-html40">
              <head><meta charset="UTF-8"></head>
              <body>${table}</body>
            </html>`;

        const blob = new Blob([excelFile], { type: 'application/vnd.ms-excel' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${heading || 'TableData'}.xls`;
        a.click();
        URL.revokeObjectURL(url);
    };

    const handleButtonClick = () => {
        if (onButtonClick) onButtonClick(selectedRows);
    };


    const isDownloadDisabled = !downloadAll && selectedRows.length === 0;

    return (
        <div style={containerStyle}>
            {label && <p>{label}</p>}
            <Box sx={{
                height: '70vh',
                overflow: "hidden",
                ...boxSx
            }}>
                {heading && (
                    <>
                        <Typography variant="h6" sx={{ fontWeight: 600, mb: 1, color: '#111', ml: 2, pt: 2 }}>
                            {heading}
                        </Typography>
                        {/* <Typography variant="body2" sx={{ mb: 2, color: '#666', ml: 2, mt: 2 }}>
                            Preview
                        </Typography> */}
                    </>
                )}

                <DataGrid
                    getRowId={(row) => row.id || row.someOtherId}
                    rows={rows || []}
                    columns={columns}
                    checkboxSelection={showCheck}
                    disableRowSelectionOnClick
                    pageSizeOptions={[5, 10, 20]}
                    initialState={{ pagination: { paginationModel: { pageSize: 5 } } }}
                    onRowSelectionModelChange={handleSelectionChange}
                    loading = {!rows}
                    getRowHeight={() => 'auto'}
                    sx={{
                        height: "100%",
                        border: 'none',
                        "& .MuiDataGrid-virtualScroller": {
                            overflowY: "auto",
                            scrollbarWidth: "none",
                        },
                        "& .MuiDataGrid-scrollbar": {
                            overflow: 'hidden'
                        },
                        "& .MuiDataGrid-virtualScroller::-webkit-scrollbar": {
                            display: "none",
                        },
                        '& .MuiDataGrid-columnHeaders': {
                            fontSize: '14px',
                        },
                        '& .MuiDataGrid-columnHeaderTitle': {
                            fontWeight: 700,
                            whiteSpace: 'normal',
                            lineHeight: '1.2',
                        },
                        '& .MuiDataGrid-cell': {
                            fontSize: '12px',
                            whiteSpace: 'normal !important',
                            wordBreak: 'break-word',
                            lineHeight: '1.4',
                            display: 'flex',
                            alignItems: 'center',
                            paddingTop: '1%',
                            paddingBottom: '1%',
                        },
                        '& .MuiDataGrid-cellContent': {
                            overflow: 'visible',
                            textOverflow: 'unset',
                            whiteSpace: 'normal',
                        },
                        '& .MuiDataGrid-row': {
                            maxHeight: 'none !important',
                        },
                        '& .MuiDataGrid-row:hover': {
                            backgroundColor: '#f1f5f9',
                        },


                        '& .MuiDataGrid-footerContainer': {
                            borderTop: 'none',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            padding: '0 16px',
                        },
                        '& .MuiTablePagination-root': {
                            margin: 0,
                        },
                        '& .MuiTablePagination-toolbar': {
                            justifyContent: 'flex-end',
                        },
                        '& .MuiTablePagination-displayedRows, & .MuiTablePagination-selectLabel': {
                            margin: 0,
                        },

                        '& .MuiDataGrid-columnSeparator': {
                            display: 'none !important',
                        },
                    }}
                />
            </Box>

            {!hideButton && buttonLabel && (
                <Box sx={{ textAlign: 'left', mt: 3 }}>
                    <Button
                        variant="contained"
                        onClick={handleDownloadExcel}
                        disabled={isDownloadDisabled}
                        sx={{
                            backgroundColor: isDownloadDisabled
                                ? '#b0b0b0'
                                : 'rgba(20, 86, 183, 1)',
                            borderRadius: '20px !important',
                            textTransform: 'none',
                            px: 2,
                            py: 1,
                            fontWeight: 500,
                            ml: 2,
                            '&:disabled': {
                                cursor: 'not-allowed',
                                opacity: 0.7,
                            },
                        }}
                    >
                        Download as .xlsx
                    </Button>

                    <Button
                        variant="outlined"
                        onClick={handleButtonClick}
                        sx={{
                            borderRadius: '20px !important',
                            textTransform: 'none',
                            px: 2,
                            py: 1,
                            fontWeight: 500,
                            ml: 2,
                        }}
                    >
                        {buttonLabel}
                    </Button>
                </Box>
            )}
        </div>
    );
}
