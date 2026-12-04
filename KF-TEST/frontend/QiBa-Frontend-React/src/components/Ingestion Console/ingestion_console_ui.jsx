import { useEffect, useState, useMemo } from "react";
import {
  Box,
  Card,
  CardContent,
  Typography,
  Button,
  TextField,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Radio,
  RadioGroup,
  FormControlLabel,
  Link,
  Stack,
  Switch
} from "@mui/material";
import './ingestion_console_ui.css'
import dayjs from "dayjs";
import { LocalizationProvider } from "@mui/x-date-pickers/LocalizationProvider";
import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs";
import { DateTimePicker } from "@mui/x-date-pickers/DateTimePicker";
import { ingestionApi, getIngestionDomains, getJobs, normalizeJobs, downloadIngestionReport } from './ingestionConsoleService';
import { DataGrid } from '@mui/x-data-grid';
import ThumbDownIcon from '@mui/icons-material/ThumbDown';
import CircularProgress from '@mui/material/CircularProgress';
import ThumbUpIcon from '@mui/icons-material/ThumbUp';
import LoadingBar from "./LoadingBar";
import InfoOutlineIcon from '@mui/icons-material/InfoOutline';
import Tooltip from '@mui/material/Tooltip';
import IngestionLandingPage from "./IngestionLandingPage";
import DownloadIcon from '@mui/icons-material/Download';
import { showAlert } from "../../common/AlertMessage";


export default function IngestionConsole() {
  const [mode, setMode] = useState("realtime");
  const [domain, setDomain] = useState(" ");
  const [domainNormName, setDomainNormName] = useState(" ");
  const [domainDesc, setDomainDesc] = useState(" ")
  const [knowledgeType, setKnowledgeType] = useState(" ");
  const [scheduleTime, setScheduleTime] = useState(null)
  const [forceRewrite, setForceRewrite] = useState(false)

  const [domainValue, setDomainValue] = useState([])
  const [knowledgeTypeValue, setKnowledgeTypeValue] = useState([])
  const [ontologyValue, setOntologyValue] = useState({})

  const [normalizedValue, setNormalizedValue] = useState({})
  const [jobs, setJobs] = useState([])
  const [files, setFiles] = useState([]);
  const [ingestionRes, setIngestionRes] = useState({})
  const [loading, setLoading] = useState(false);
  const [downloadingId, setDownloadingId] = useState(null);
  const [errorMsg, setErrorMsg] = useState("")



  const columns = [
    {
      field: 'jobId',
      headerName: 'Job ID',
      flex: 1,
      align: 'center',
      headerAlign: 'center',
    },

    {
      field: 'domain',
      headerName: 'Domain',
      flex: 1.2,
      align: 'center',
      headerAlign: 'center',
    },
    {
      field: 'phase',
      headerName: 'Phase',
      flex: 1,
      align: 'center',
      headerAlign: 'center',
    },
    {
      field: 'status',
      headerName: 'Status',
      flex: 1,
      align: 'center',
      headerAlign: 'center',
      renderCell: (params) => (
        <Box
          sx={{
            color: statusColorMap[params.value?.toLowerCase()],
            fontWeight: 500,
          }}
        >

          {params.value.toLowerCase() == "failed" && <ThumbDownIcon color="error" />}
          {params.value.toLowerCase() == "running" && <CircularProgress size="12px" />}
          {params.value.toLowerCase() == "succeeded" && <ThumbUpIcon color="success" />}
          <span style={{ paddingLeft: '5px' }}></span>
          {params.value
            ?.toLowerCase()
            .replace(/^\w/, (c) => c.toUpperCase())
          }

        </Box>
      ),
    },
    {
      field: 'progress',
      headerName: 'Progress',
      flex: 1,
      sortable: false,
      align: 'center',
      headerAlign: 'center',

      renderCell: (params) => {
        const colorValue =
          statusColorMap[params.row.status?.toLowerCase()]?.split('.')[0];

        return <Box
          sx={{
            width: '100%',
            height: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <LoadingBar value={params.value || 0} color={colorValue} />
        </Box>

      },
    }
    ,
    // {
    //   field: 'report',
    //   headerName: 'Report',
    //   flex: 1,
    //   sortable: false,
    //   filterable: false,
    //   align: 'center',
    //   headerAlign: 'center',
    //   renderCell: (params) => (
    //     <Button
    //       variant="text"
    //       size="small"
    //       onClick={() => downloadIngestionReport(params?.row?.id || '')}
    //     >
    //       <DownloadIcon />
    //     </Button>
    //   ),
    // }
    {
      field: "report",
      headerName: "Report",
      flex: 1,
      sortable: false,
      filterable: false,
      align: "center",
      headerAlign: "center",
      renderCell: (params) => {
        const jobId = params?.row?.id;

        const isDownloading = downloadingId === jobId;

        const handleDownload = async () => {
          try {
            setDownloadingId(jobId);
            await downloadIngestionReport(jobId);
          } catch (err) {
            console.error(err);
          } finally {
            setDownloadingId(null);
          }
        };

        return (
          <Button
            variant="text"
            size="small"
            onClick={handleDownload}
            disabled={isDownloading}
            sx={{ minWidth: 40 }}
          >
            {isDownloading ? (
              <CircularProgress size={20} />
            ) : (
              <DownloadIcon />
            )}
          </Button>
        );
      },
    }


  ];







  const statusColorMap = {
    running: "info.main",
    completed: "success.main",
    failed: "error.main",
    pending: "warning.main",
    succeeded: "success.main",

  };


  useEffect(() => {
    getIngestionDomains()
      .then((res) => {
        const domains = res?.domains ?? [];


        const domainValues = domains.map(
          (d) => d.display_name
        );


        const normalizedMap = domains.reduce((acc, d) => {
          acc[d.display_name] = d.name;
          return acc;
        }, {});


        const descMap = domains.reduce((acc, d) => {
          acc[d.display_name] = d.description;
          return acc;
        }, {});


        setDomainValue(domainValues);
        setNormalizedValue(normalizedMap);
        setDomainDesc(descMap)
      })
      .catch((err) => {
        console.error("Failed to load domains", err);
      });




    setKnowledgeTypeValue(['QE Knowledge Base - Requirement Documents, Architecture Diagrams, product / Process Workflows, SOPs, Policies, QE Assets',
      // 'TestOps Intelligence - Past Failures, Defect patterns etc'
    ])

    setOntologyValue({
      'QE Knowledge Base - Requirement Documents, Architecture Diagrams, product / Process Workflows, SOPs, Policies, QE Assets': 'A',
      // 'TestOps Intelligence - Past Failures, Defect patterns etc': 'B',
    })




    let isMounted = true;

    const fetchJobs = async () => {
      try {
        const res = await getJobs();
        if (!isMounted) return;

        const normalized = normalizeJobs(res);
        setJobs(normalized);
        showAlert("Job Dashboard Refreshed", "success")
      } catch (err) {
        if (isMounted) {
          console.error("Failed to load jobs", err);
        }
      }
    };


    fetchJobs();


    const intervalId = setInterval(fetchJobs, 60 * 1000);


    return () => {
      isMounted = false;
      clearInterval(intervalId);
    };



  }, [])

  useEffect(() => {

    if (domainValue.length > 0) {
      setDomain(' ');
      setDomainNormName(' ')
    }
  }, [domainValue]);

  useEffect(() => {

    if (knowledgeTypeValue.length > 0) {
      setKnowledgeType(" ");
    }
  }, [knowledgeTypeValue]);

  const rows = useMemo(
    () =>
      jobs.map((job) => ({
        id: job.jobId,
        ...job,
      })),
    [jobs]
  );


  const submitIngestionCheck = () => {
    if (domainNormName !== " " && files.length > 0) {
      setErrorMsg("")
      getDetails()
    }
    else {
      if (domainNormName == " " && (!files || files.length === 0)) {
        setErrorMsg("Banking Domain and file upload are required")
      } else if (domainNormName == " ") {
        setErrorMsg("Banking Domain is required");
      } else if (!files || files.length === 0) {
        setErrorMsg("Please upload at least one file")
      }

    }
  }

  const getDetails = async () => {
    try {
      setLoading(true);

      const formData = new FormData();

      formData.append("domain", domainNormName);
      formData.append("force_rewrite", forceRewrite);

      if (scheduleTime) {
        formData.append("scheduleTime", scheduleTime);
      }


      // formData.append("knowledgeType", knowledgeType);
      // formData.append("ontology", JSON.stringify(ontologyValue[knowledgeType]));
      // formData.append("mode", mode);

      files.forEach((file) => {
        formData.append("files", file);
      });

      const data = await ingestionApi(formData);
      setIngestionRes(data);
      showAlert("Job Submitted Successfully", "success")
      getAllJobs();
      setDefaultData()


    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const getAllJobs = async () => {
    try {
      const res = await getJobs();

      const normalized = normalizeJobs(res);
      setJobs(normalized);

    } catch (err) {

      console.error("Failed to load jobs", err);

    }
  }


  const setDefaultData = () => {
    setDomain(" ")
    setDomainNormName(" ")
    setDomainDesc(" ")
    setKnowledgeType(" ")
    setForceRewrite(false)
    setFiles([])
    setErrorMsg("")
  }


  return (
    <div className="wrapper hide-scrollbar" style={{
      height: "90vh",
      overflowY: "auto",
      backgroundColor: "#f8f9fb",
    }}>
      <Box sx={{
        p: '0 3', width: "80%",
        mx: "auto",
      }}>
        <Stack spacing={2}>

          <Card sx={{ borderRadius: 3, boxShadow: 3 }}>
            <CardContent>
              <Typography variant="h5" fontWeight={600}>
                Knowledge Fabric Ingestion
              </Typography>
              <Typography color="text.secondary">
                Define domain, knowledge type, and ingest data
              </Typography>
              <Box
                sx={{
                  mt: 0,
                  display: "flex",
                  justifyContent: "center",
                }}
              >

                <IngestionLandingPage />
              </Box>
            </CardContent>
          </Card>


          <Card sx={{ borderRadius: 3, marginTop: '10px !important' }}>
            <CardContent>
              <Stack spacing={3}>
                <Typography variant="h6" fontWeight={600} >
                  Ingestion Context
                </Typography>

                <div className="d-flex align-items-center">
                  <FormControl sx={{ width: '90%' }} fullWidth>
                    <InputLabel sx={{ fontSize: '0.975rem' }}>Banking Domain *</InputLabel>
                    <Select

                      value={domain}
                      label="Banking Domain *"
                      displayEmpty
                      onChange={(e) => {
                        setDomain(e.target.value)
                        setDomainNormName(normalizedValue[e.target.value])

                      }}
                    >
                      <MenuItem value=" " disabled>
                        Select One
                      </MenuItem>
                      {domainValue.map(value => {
                        return <MenuItem key={value} value={value}>
                          {value}

                        </MenuItem>
                      })}

                    </Select>
                  </FormControl>
                  <Box
                    sx={{
                      // width: '100%',
                      height: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      marginLeft: '1%'
                    }}
                  >
                    {domain.trim() && <Tooltip title={domainDesc[domain]} placement="right" slotProps={{ tooltip: { sx: { fontSize: '0.7875rem' } } }}>
                      <InfoOutlineIcon
                        color="primary"
                        sx={{ cursor: 'pointer' }}
                      />
                    </Tooltip>
                    }

                  </Box>

                </div>



                <FormControl sx={{ width: '90%' }} fullWidth>
                  <InputLabel sx={{ fontSize: '0.975rem' }}>Quality Knowledge Base *</InputLabel>

                  <Select
                    displayEmpty
                    value={knowledgeType}
                    label="Quality Knowledge Base *"
                    onChange={(e) => setKnowledgeType(e.target.value)}
                    renderValue={(selected) =>
                      selected?.trim()
                        ? selected.split("-")[0].trim()
                        : "Select One"
                    }


                  >

                    <MenuItem value=" " disabled>
                      Select One
                    </MenuItem>
                    {knowledgeTypeValue.map((value) => {
                      const [title, description] = value.split('-');

                      return (
                        <MenuItem key={value} value={value} sx={{ alignItems: 'flex-start' }}>
                          <Box>

                            <Typography fontWeight={500}>
                              {title.trim()}
                            </Typography>


                            {description && (
                              <Typography
                                variant="caption"
                                color="text.secondary"
                                sx={{ display: 'block', mt: 0.5 }}
                              >
                                ({description.trim()})
                              </Typography>
                            )}
                          </Box>
                        </MenuItem>
                      );
                    })}
                  </Select>
                </FormControl>




                {ontologyValue[knowledgeType] && <Typography variant="body2" style={{ marginTop: 0 }}>
                  <Link
                    component="button"
                    underline="hover"
                    disabled={!ontologyValue[knowledgeType]}
                    onClick={() => {
                      if (!ontologyValue[knowledgeType]) {
                        window.open(
                          `https://google.com/${ontologyValue[knowledgeType]}`,
                          "_blank",
                          "noopener,noreferrer"
                        );
                      }
                    }}
                  >
                    View ontology details
                  </Link>

                </Typography>}


                <FormControl fullWidth>
                  <Typography variant="subtitle2" fontWeight={500} mb={0.5} fontSize="0.7875rem">
                    Upload  Files *
                  </Typography>

                  <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                    <Button
                      variant="outlined"
                      size="small"
                      component="label"
                      sx={{
                        minWidth: 'auto',
                        px: 1.5,
                        py: 0.5,
                        textTransform: 'none',
                        fontSize: '1.1rem',
                      }}
                    >
                      Choose files
                      <input
                        type="file"
                        hidden
                        multiple
                        onChange={(e) => setFiles(Array.from(e.target.files))}
                      />
                    </Button>

                    <Typography variant="caption" color="text.secondary">
                      (Choose DOCX, PDF, XLSX, TXT, CSV files (Max 50 files, 100MB each))
                    </Typography>
                  </Box>


                  {files.length > 0 && (
                    <Box mt={0.5}>
                      {files.map((file, idx) => (
                        <Typography
                          key={idx}
                          variant="caption"
                          color="text.secondary"
                          display="block"
                        >
                          • {file.name}
                        </Typography>
                      ))}
                    </Box>
                  )}
                </FormControl>




                <FormControl style={{ marginTop: '1%' }}>
                  <Box sx={{ display: "flex", alignItems: "center", gap: '1' }}>
                    <Typography variant="body2" fontSize="0.7875rem">
                      Force rewrite
                    </Typography>

                    <Switch
                      checked={forceRewrite}
                      onChange={(e) => setForceRewrite(e.target.checked)}
                      color="primary"
                    />
                  </Box>
                </FormControl>





                <FormControl style={{ marginTop: '1%' }}>
                  <Typography variant="subtitle2" fontWeight={500} fontSize="0.7875rem">
                    Ingestion Mode *
                  </Typography>
                  <RadioGroup
                    row
                    value={mode}
                    onChange={(e) => {
                      if (e.target.value === "realtime")
                        setScheduleTime(null)
                      setMode(e.target.value)
                    }}
                  >
                    <FormControlLabel
                      value="realtime"
                      control={<Radio />}
                      label="Realtime"
                    />
                    <FormControlLabel
                      disabled
                      value="scheduled"
                      control={<Radio />}
                      label="Scheduled (Coming Soon)"
                    />
                  </RadioGroup>
                </FormControl>

                {mode === "scheduled" && (
                  <LocalizationProvider dateAdapter={AdapterDayjs}>
                    <DateTimePicker
                      label="Schedule (if any)"
                      value={scheduleTime ? dayjs(scheduleTime) : null}
                      onChange={(newValue) => {
                        setScheduleTime(newValue ? newValue.toISOString() : null);
                      }}
                      slotProps={{
                        textField: {
                          fullWidth: true,
                          placeholder: "Cron / Date-Time",
                        },
                      }}
                    />
                  </LocalizationProvider>
                )}



                {errorMsg && (
                  <Typography
                    sx={{
                      color: 'error.main',
                      textAlign: 'center',
                      mt: 1,
                      fontSize: '1.1rem',
                      width: '90%',
                      mx: 'auto',
                    }}
                  >
                    {errorMsg}
                  </Typography>
                )}

                <Button
                  variant="contained"
                  size="large"
                  fullWidth
                  onClick={submitIngestionCheck}
                  disabled={loading}
                  sx={{ width: "90%", position: "relative" }}
                >
                  {loading ? (
                    <CircularProgress size={24} sx={{ color: "white" }} />
                  ) : (
                    "Submit Ingestion"
                  )}
                </Button>







              </Stack>
            </CardContent>
          </Card>



          <Card sx={{ borderRadius: 3, marginTop: '10px !important' }}>
            <CardContent>
              <Typography variant="h6" fontWeight={600} mb={2} >
                Ingestion Jobs
              </Typography>

              <hr />

              <DataGrid
                rows={rows}
                columns={columns}

                disableRowSelectionOnClick
                pageSizeOptions={[5]}
                initialState={{
                  pagination: {
                    paginationModel: { pageSize: 5, page: 0 },
                  },
                }}
                sx={{
                  border: 'none',
                  '& .MuiDataGrid-columnHeaders': {
                    backgroundColor: '#f3f2f2ff',
                    fontWeight: 600,
                    fontSize: '1.1rem',
                  },
                  '& .MuiDataGrid-columnHeaderTitle': {
                    fontWeight: 600,
                  },
                  '& .MuiDataGrid-cell': {
                    fontSize: '1.1rem',
                  },
                  '& .MuiDataGrid-footerContainer p': {
                    marginTop: 'revert',
                  },

                }}
              />




            </CardContent>
          </Card>



        </Stack>
      </Box>
    </div >
  );
}
