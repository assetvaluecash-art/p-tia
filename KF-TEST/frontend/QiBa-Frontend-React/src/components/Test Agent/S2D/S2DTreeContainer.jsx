import { Box, Button, Typography, IconButton } from "@mui/material";
import { useState, useMemo, useEffect, useRef } from "react";
import S2DTreeView from "./S2DTreeView";
import AssessmentStandardsSelector from "./S2DScorer/AssessmentStandardsSelector";
import AssignmentOutlinedIcon from "@mui/icons-material/AssignmentOutlined";
import SchoolOutlinedIcon from "@mui/icons-material/SchoolOutlined";
import AnalyticsOutlinedIcon from "@mui/icons-material/AnalyticsOutlined";
import StageStepper from "./Stepper/StageStepper";
import getUserDataFromLocalStorage from "../../LocalStorage/localStorageService";
import BDDInputs from "./BDD/BDDInputs";
import {
  getFirstSelectableStory,
  getInputDetails,
  getStoryDetails,
  getViewDetails,
  statusUpdate,
} from "./s2dService";
import LoaderOverlay from "../../../common/LoaderOverlay";
import ScorerResponse from "./S2DScorer/ScorerResponse";
import { usePostStream } from "./usePostStream";
import S2DStreamStatusViewer from "./S2DStreamStatusViewer";
import PlayArrowOutlinedIcon from "@mui/icons-material/PlayArrowOutlined";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import ExpandLessIcon from "@mui/icons-material/ExpandLess";
import { setStoryDetails, setExpandStepper } from "./s2dSlice";
import EnrichmentResponse from "./Enrichment/EnrichmentResponse";
import EnrichmentInput from "./Enrichment/EnrichmentInput";
import TestIdeasInput from "./Test Ideas/TestIdeasInput";
import TestIdeasResponse from "./Test Ideas/TestIdeasResponse";
import TestCaseInput from "./TestCases/TestCaseInput";
import TestCaseResponse from "./TestCases/TestCaseResponse";
import { useSelector, useDispatch } from "react-redux";
import BDDResponse from "./BDD/BDDResponse";
import Reports from "./Reports/Reports";

//Constants and ENV files changes

const STAGE_STATUSES = {
  PENDING: "pending",
  PROCESSING: "processing",
  SUCCESS: "success",
  FAILED: "failed",
  COMPLETED: "completed",
  NA: "n/a",
  SKIPPED_WITH_UPLIFT:"skipped_with_uplift",
};

const ASSESSMENT_STANDARDS = [
  {
    id: "INVEST",
    label: "INVEST",
    desc: "6 Agile principles",
    icon: AssignmentOutlinedIcon,
    envKey: "VITE_SHOW_INVEST",
  },
  {
    id: "ISO25010",
    label: "ISO 25010",
    desc: "Quality characteristics",
    icon: AnalyticsOutlinedIcon,
    envKey: "VITE_SHOW_ISO25010",
  },
  {
    id: "ISTQB",
    label: "ISTQB / ASTQB",
    desc: "Testing standards",
    icon: SchoolOutlinedIcon,
    envKey: "VITE_SHOW_ISTQB",
  },
];

//Css Styles

const ROOT_SX = {
  display: "flex",
  width: "100%",
  height: "calc(100vh - 100px)",
  overflow: "hidden",
  fontFamily: "'DM Sans', system-ui, sans-serif !important",
  "& *": { fontFamily: "'DM Sans', system-ui, sans-serif !important" },
};

const CONTENT_PANEL_SX = {
  width: "100%",
  marginLeft: "1%",
  height: "100%",
  minHeight: 0,
  display: "flex",
  flexDirection: "column",
  scrollbarWidth: "none",
  msOverflowStyle: "none",
  "&::-webkit-scrollbar": { display: "none" },
};

const CENTERED_BOX_SX = {
  height: "60vh",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
};

const SUCCESS_SCROLL_BOX_SX = {
  flex: 1,
  minHeight: 0,
  overflowY: "auto",
  scrollbarWidth: "none",
  msOverflowStyle: "none",
  "&::-webkit-scrollbar": { display: "none" },
};

const PENDING_SCROLL_BOX_SX = {
  flex: 1,
  minHeight: 0,
  overflowY: "auto",
  scrollbarWidth: "none",
  msOverflowStyle: "none",
  "&::-webkit-scrollbar": { display: "none" },
};

const FAILED_BOX_SX = {
 
  height: "auto",
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  justifyContent: "center",
};

const RETRY_BUTTON_SX = {
  pr: 2,
  borderColor: "#2563EB",
  color: "#2563EB",
};

const FULL_HEIGHT_CENTER_SX = {
  height: "100%",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
};

function EmptyState({ errorMsg }) {
  return (
    <Box sx={FULL_HEIGHT_CENTER_SX}>
      <Typography variant="body2" color="text.secondary">
        {errorMsg?.trim() ? (
          <span style={{ color: "#DC2626" }}>{errorMsg}</span>
        ) : (
          "Select a Story ID to view details"
        )}
      </Typography>
    </Box>
  );
}

function StageContent({
  status,
  current,
  enabledStandards,
  selected,
  setSelected,
  handleStart,
  running,
  selectedStory,
  logs,
  isError,
  scorerResponse,
  errorMsg,
  expandStepper,
  impactedPathFlag,
  setImpactedPathFlag,
  nfrsFlag,
  setNfrsFlag,
  updateStatus,
  inputResponse,
  storyIdValue,
  emailId,
  s2dStoryId,
  isTestCasesEditable,
  isTestIdeasEditable,
  isScorerSkipUpliftAllowed,
  isEnrichmentSkipUpliftAllowed,
  isEnrichmentSkipped,
  selectedPlatformName,
}) {
  if (status === STAGE_STATUSES.PENDING) {
    return (
      <>
        {current === 0 && (
          <AssessmentStandardsSelector
            standards={enabledStandards}
            selected={selected}
            setSelected={setSelected}
            run={handleStart}
            running={running}
            storyId={selectedStory}
          
          />
        )}
        {current === 1 && (
          <EnrichmentInput
            impactedPathFlag={impactedPathFlag}
            setImpactedPathFlag={setImpactedPathFlag}
            nfrsFlag={nfrsFlag}
            setNfrsFlag={setNfrsFlag}
            running={running}
            run={handleStart}
            storyId={selectedStory}
          />
        )}

        {current === 2 && (
          <>
            <Typography
              variant="subtitle2"
              fontWeight={700}
              fontSize="1rem"
              sx={{
                // fontWeight: 600,
                // fontSize: 12,
                mb: "0.5px",
                ml: 1,
              }}
            >
              Test Idea Generation → Uplifted Story Context → Ready for Test
              Idea Generation
            </Typography>

            <Box
              sx={{
                ...PENDING_SCROLL_BOX_SX,
                p: "6px 6px 0px 6px",
                mb: 2,
              }}
            >
              <TestIdeasInput
                storyId={storyIdValue}
                response={inputResponse}
                run={handleStart}
                emailId={emailId}
                s2dStorySrNo={s2dStoryId}
                isSkipUplift={inputResponse?.skipUplift || false}
                updateStatus={updateStatus}
              />
            </Box>
          </>
        )}
        {current === 3 && (
          <>
            <Typography
              variant="subtitle2"
              fontWeight={700}
              fontSize="1rem"
              sx={{
                // fontWeight: 600,
                // fontSize: 12,
                mb: "0.5px",
                ml: 1,
              }}
            >
              Upload supporting artifacts to generate effective Test Cases
            </Typography>

            <Box
              sx={{
                ...PENDING_SCROLL_BOX_SX,
                p: "6px 6px 0px 6px",
                mb: 2,
              }}
            >
              <TestCaseInput
                storySerNo={s2dStoryId}
                storyId={storyIdValue}
                response={inputResponse}
                run={handleStart}
                selectedPlatformName={selectedPlatformName}
                emailId={emailId}
              />
            </Box>
          </>
        )}
        {current === 4 && (
          <>
            <Typography
              variant="subtitle2"
              fontWeight={700}
              fontSize="1rem"
              sx={{
                // fontWeight: 600,
                // fontSize: 12,
                mb: "0.5px",
                ml: 1,
              }}
            >
              BDD Input Screen
            </Typography>

            <Box
              sx={{
                ...PENDING_SCROLL_BOX_SX,
                p: "6px 6px 0px 6px",
                mb: 2,
              }}
            >
              <BDDInputs
                storySerNo={s2dStoryId}
                storyId={storyIdValue}
                response={inputResponse}
                run={handleStart}
                selectedPlatformName={selectedPlatformName}
                emailId={emailId}
              />
            </Box>
          </>
        )}
      </>
    );
  }

  if (status === STAGE_STATUSES.PROCESSING) {
    return (
      <Box>
        <S2DStreamStatusViewer
          logs={logs}
          isError={isError}
          expandStepper={expandStepper}
        />
      </Box>
    );
  }

  if (
    status === STAGE_STATUSES.SUCCESS ||
    status === STAGE_STATUSES.COMPLETED ||
    status === STAGE_STATUSES.SKIPPED_WITH_UPLIFT
  ) {
    return (
      <Box sx={SUCCESS_SCROLL_BOX_SX}>
        {current === 0 ? (
          <ScorerResponse
            apiResponse={scorerResponse}
            updateStatus={updateStatus}
            isScorerSkipUpliftAllowed={isScorerSkipUpliftAllowed}
            isEnrichmentSkipped={isEnrichmentSkipped}
            s2dStorySrNo={s2dStoryId}
          />
        ) : current === 1 ? (
          <EnrichmentResponse
            apiResponse={scorerResponse}
            updateStatus={updateStatus}
            isEnrichmentSkipUpliftAllowed={isEnrichmentSkipUpliftAllowed}
              s2dStorySrNo={s2dStoryId}
          />
        ) : current === 2 ? (
          <TestIdeasResponse
            data={scorerResponse?.test_sc_excel_json || []}
            evalData={scorerResponse?.evalData || {}}
            summary={scorerResponse?.summary || []}
            col={scorerResponse?.tc_sc_column_details || []}
            updateStatus={updateStatus}
            emailId={emailId}
            s2dStorySrNo={s2dStoryId}
            editable={isTestIdeasEditable}
            insight_id={
              Array.isArray(scorerResponse?.insight_ids) &&
              scorerResponse.insight_ids.length > 0
                ? scorerResponse.insight_ids
                : []
            }
            eval_id={scorerResponse?.eval_id}
            storyId={storyIdValue}
          />
        ) : current === 3 ? (
          <TestCaseResponse
            emailId={emailId}
            s2dStorySrNo={s2dStoryId}
            insight_id={
              Array.isArray(scorerResponse?.insight_ids) &&
              scorerResponse.insight_ids.length > 0
                ? scorerResponse.insight_ids
                : []
            }
            data={
              scorerResponse?.test_case_excel_json || {
                execution_planner: {},
                generated_test_cases: [],
                reuse_traceability: [],
              }
            }
            evalData={scorerResponse?.evalData || {}}
            summary={scorerResponse?.summary || []}
            editable={isTestCasesEditable}
            storyId={storyIdValue}
            updateStatus={updateStatus}
            colsProp={scorerResponse?.test_case_column_details || []}
            eval_id={scorerResponse?.eval_id}
            is_push_to_platform={Boolean(scorerResponse?.is_push_to_platform)}
          />
        ) : current === 4 ? (
          <BDDResponse
            apiResponse={scorerResponse}
            storyID={selectedStory}
            updateStatus={updateStatus}
          />
        ) : current === 5 ? (
          <Reports
            data={scorerResponse}
            storyID={selectedStory}
            s2d_story_sr_no={s2dStoryId}
          />
        ) : (
          <Typography>Completed</Typography>
        )}
      </Box>
    );
  }

  if (status === STAGE_STATUSES.FAILED) {
    return (
      <Box sx={FAILED_BOX_SX}>
        <Box>
          <Typography variant="body2" color="text.secondary">
            {errorMsg?.trim() ? (
              <span style={{ color: "#DC2626" }}>{errorMsg}</span>
            ) : (
              "Something went wrong. Please retry."
            )}
          </Typography>
        </Box>
        <Box sx={{ gap: 1, mt: 2 }}>
          <Button
            variant="outlined"
            onClick={() => handleStart("retry", current)}
            startIcon={<PlayArrowOutlinedIcon sx={{ fontSize: "1.225rem" }} />}
            sx={RETRY_BUTTON_SX}
          >
            Retry
          </Button>
        </Box>
      </Box>
    );
  }

  return null;
}

export default function S2DTreeContainer({ treeData, storyIdValue }) {
  // All Refs
  const activeStreamStoryRef = useRef(null);
  const lastTriggeredId = useRef(null);
  const isStreaming = useRef(false);
  const hasRefetchedRef = useRef(false);
  const activeStreamIdRef = useRef(null);

  // All State
  const [loading, setLoading] = useState(false);
  const [selectedStory, setSelectedStory] = useState();
  const [selected, setSelected] = useState([]);
  const [running, setRunning] = useState(false);
  const [current, setCurrent] = useState();
  const [completed, setCompleted] = useState([]);
  const [stages, setStages] = useState([]);
  const [stepperRes, setStepperRes] = useState();
  const [refreshChild, setRefreshChild] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [taskId, setTaskId] = useState();
  const [scorerResponse, setScorerResponse] = useState();
  const [s2dStoryId, setS2dStoryId] = useState("");
  // const [expandStepper, setExpandStepper] = useState(true);
  const [impactedPathFlag, setImpactedPathFlag] = useState(true);
  const [nfrsFlag, setNfrsFlag] = useState(true);
  const [inputResponse, setInputResponse] = useState({});
  const [isTestIdeasEditable, setIsTestIdeasEditable] = useState(true);
  const [isTestCasesEditable, setIsTestCasesEditable] = useState(true);
  const [isScorerSkipUpliftAllowed, setIsScorerSkipUpliftAllowed] = useState(true);
  const [isEnrichmentSkipUpliftAllowed, setIsEnrichmentSkipUpliftAllowed] = useState(true);
  const [isEnrichmentSkipped, setIsEnrichmentSkipped] = useState(false);

  const dispatch = useDispatch();
  //
  const selectedPlatformName = useSelector(
    (state) => state.s2d.selectedPlatformName,
  );
  const { expandStepper } = useSelector((state) => state.s2d);

  // All Memo
  const emailId = useMemo(() => getUserDataFromLocalStorage()?.emailId, []);
  const token = useMemo(() => getUserDataFromLocalStorage()?.authToken, []);
  const s2d_work_items_sr_no = useMemo(
    () => treeData?.data?.epic?.s2d_work_items_sr_no || "",
    [],
  );
  const enabledStandards = useMemo(
    () =>
      ASSESSMENT_STANDARDS.filter(
        (s) => import.meta.env[s.envKey] === "true",
      ).map(({ envKey, ...rest }) => rest),
    [],
  );

  const { logs, start, isCompleted, isError, result, stop } = usePostStream();

  const getCurrentStepperStatus = () =>
    (stages.find((stage) => stage.id === current)?.status || "").toLowerCase();

  const getStatusById = (id) => {
    return (
      stages.find((stage) => stage.id === id)?.status || ""
    ).toLowerCase();
  };

  const handleStart = (mode_of_exe = "initiate", agent_id, data) => {
    setErrorMsg("");

    if (isStreaming.current) return;

    isStreaming.current = true;
    hasRefetchedRef.current = false;
    activeStreamStoryRef.current = s2dStoryId;

    const payload = {
      agent_id: current || agent_id,
      user_emailid: emailId,
      s2d_story_sr_no: s2dStoryId,
      mode_of_exe,
    };

    if ((current || agent_id) == 0) {
      payload.invest_flag =
        mode_of_exe === "initiate"
          ? (selected || []).includes("INVEST")
          : false;

      payload.istqb_flag =
        mode_of_exe === "initiate" ? (selected || []).includes("ISTQB") : false;

      payload.iso_flag =
        mode_of_exe === "initiate"
          ? (selected || []).includes("ISO25010")
          : false;
    }

    if ((current || agent_id) == 1) {
      payload.impacted_path_flag =
        mode_of_exe === "initiate" ? impactedPathFlag : false;

      payload.nfrs_flag = mode_of_exe === "initiate" ? nfrsFlag : false;
    }

    if ((current || agent_id) == 3) {
      payload.reuse_test_case_flag = data?.reuse_test_case_flag;

      payload.ref_test_case_id = data?.ref_test_case_id;
    }

    if ((current || agent_id) == 4) {
      payload.automation_tool = data?.automation_tool;
    }

    start(payload);
  };

  const handleStoryDetails = async ({
    item_id,
    emailId,
    s2d_work_items_sr_no,
    s2d_story_sr_no,
  }) => {
    try {
      const data = await getStoryDetails({
        s2d_work_items_sr_no,
        s2d_story_sr_no,
      });

      setSelectedStory(item_id);
      setStages(data?.status || []);
      setStepperRes(data);
      setSelected([]);
      setErrorMsg("");
    } catch (err) {
      setSelectedStory();
      setErrorMsg(
        typeof err?.response?.data?.detail === "string"
          ? err.response.data.detail
          : "Error Loading Story",
      );
    }
  };

  const handleClickStory = async (data) => {
    if (data?.item_id || data?.story_summary || data?.story_description)
      dispatch(
        setStoryDetails({
          storyId: data?.item_id,
          storySumm: data?.story_summary,
          storyDesc: data?.story_description,
        }),
      );

    isStreaming.current = false;
    activeStreamStoryRef.current = null;
    setS2dStoryId(data?.s2d_story_sr_no || data?.s2dStoryId);
    setLoading(true);
    await handleStoryDetails({
      item_id: data?.item_id || storyIdValue,
      emailId,
      s2d_work_items_sr_no,
      s2d_story_sr_no: data?.s2d_story_sr_no || data?.s2dStoryId || s2dStoryId,
    });

    setLoading(false);
    setRefreshChild((prev) => !prev);
  };

  const onSelect = async (data, meta = {}) => {
    setErrorMsg("");
    setCurrent(data?.id);
    setScorerResponse({});

    const status = (data?.status || "").toLowerCase();

    if (
      [
        STAGE_STATUSES.COMPLETED,
        STAGE_STATUSES.FAILED,
        STAGE_STATUSES.SUCCESS,
        STAGE_STATUSES.SKIPPED_WITH_UPLIFT

      ].includes(status)
    ) {
      setLoading(true);
      try {
        const response = await getViewDetails(
          data,
          emailId,
          selectedStory,
          s2d_work_items_sr_no,
          data?.s2d_story_sr_no || "",
          data?.id,
        );

        if (status !== STAGE_STATUSES.FAILED) {
          setScorerResponse(response);
        } else {
          setScorerResponse({});
          setErrorMsg(
            typeof response?.detail === "string" ? response?.detail : "Error",
          );
        }
      } catch (err) {
        setScorerResponse({});
        setErrorMsg(
          typeof err?.response?.data?.detail === "string"
            ? err?.response?.data?.detail
            : "Error fetching data",
        );
      } finally {
        setLoading(false);
      }
    } else if (status === STAGE_STATUSES.PROCESSING) {
      if (meta.fromStagesEffect && isStreaming.current) return;
      if (isStreaming.current) return;
      handleStart("re_engage", current ? current : data.id);
    } else if (status === STAGE_STATUSES.PENDING) {
      setLoading(true);

      const inputDefaults = {
        2: {
          acceptanceCriteria: [],
          nfrs: [],
          impacted_path_triplets: [],
          isNrfsAllowed: false,
          pastIncident: true,
          pastImpact: true,
          riskRank: true,
        },
        3: {
          pulseTotal: 0,
          pulseSelected: 0,
          userTotal: 0,
          userSelected: 0,
          testCaseReferenceFile: [],
          screenshots: [],
        },
        4: {
          pulseTotal: 0,
          pulseSelected: 0,
          userTotal: 0,
          userSelected: 0,
          bddContextFile: [],
          screenshots: [],
        },
      };

      if ([2, 3, 4].includes(data?.id)) {
        setInputResponse(inputDefaults[data.id]);

        try {
          const response = await getInputDetails({
            s2dStoryId,
            id: data.id,
            emailId,
          });
          setInputResponse(response);
        } catch (err) {
          setScorerResponse({});

          setErrorMsg(
            typeof err?.response?.data?.detail === "string"
              ? err.response.data.detail
              : "Error fetching data",
          );
        } finally {
          setLoading(false);
        }
      }

      setLoading(false);
    }
  };

  // All Effects

  useEffect(() => {
    dispatch(setExpandStepper(true));
    const firstStory = getFirstSelectableStory(treeData?.data?.epic);
    if (firstStory) handleClickStory(firstStory);
    return () => dispatch(setStoryDetails({}));
  }, []);

  useEffect(() => {
    dispatch(setExpandStepper(true));
  }, [treeData]);

  //Change value of editable TC and TI based on Stage change
  useEffect(() => {
    const allowedEdit = ["n/a", "", "pending"];
    const isTestIdeasEditable = allowedEdit.includes(getStatusById(3));
    const isTestCasesEditable = allowedEdit.includes(getStatusById(4));
    const isScorerSkipUpliftAllowed=allowedEdit.includes(getStatusById(1))
    const isEnrichmentSkipUpliftAllowed=allowedEdit.includes(getStatusById(2))
    const isEnrichmentSkipped = getStatusById(1) === "skipped" || getStatusById(1) === "skipped_without_uplift" 
    setIsTestIdeasEditable(isTestIdeasEditable);
    setIsTestCasesEditable(isTestCasesEditable);
    setIsScorerSkipUpliftAllowed(isScorerSkipUpliftAllowed)
    setIsEnrichmentSkipUpliftAllowed(isEnrichmentSkipUpliftAllowed)
    setIsEnrichmentSkipped(isEnrichmentSkipped)
   
  }, [stages]);

  // Re-fetch story details once streaming completes or errors out
  useEffect(() => {
    if (!(isCompleted || isError)) return;

    const activeStory = activeStreamStoryRef.current;
    if (!activeStory) return;
    if (hasRefetchedRef.current) return;

    hasRefetchedRef.current = true;
    handleClickStory({ key: activeStory, s2dStoryId });

    isStreaming.current = false;
    activeStreamStoryRef.current = null;
  }, [isCompleted, isError]);

  // Reset/stop streaming state whenever the selected story changes
  useEffect(() => {
    lastTriggeredId.current = null;
    stop();
    isStreaming.current = false;
    activeStreamStoryRef.current = null;
  }, [selectedStory]);

  //Show logs and change pending/failed status to processing
  useEffect(() => {
    if (!logs) return;
    if (activeStreamStoryRef.current == null) return;

    setStages((prevStages) => {
      let updated = false;
      const newStages = prevStages.map((stage) => {
        const stageStatus = (stage.status || "").toLowerCase();
        const isPendingOrFailed =
          stageStatus === STAGE_STATUSES.PENDING ||
          stageStatus === STAGE_STATUSES.FAILED;

        if (stage.id === current && isPendingOrFailed) {
          updated = true;
          return { ...stage, status: "processing" };
        }
        return stage;
      });
      return updated ? newStages : prevStages;
    });

    setLoading(false);
  }, [logs]);

  //Get latest current + completed stages whenever the stages  changes

  useEffect(() => {
    if (!stages?.length) return;

    const naIndex = stages.findIndex(
      (item) =>
        (item?.status || "").toLowerCase() === STAGE_STATUSES.NA ||
        item.status == null,
    );

    const currentItem =
      naIndex === -1
        ? stages[stages.length - 1]
        : naIndex > 0
          ? stages[naIndex - 1]
          : stages[0];

    const completedItems = stages
      .filter((item) => item.status === STAGE_STATUSES.SUCCESS)
      .map((item) => item.id);

    setCurrent(currentItem ? currentItem.id : 0);
    setCompleted(completedItems);
    setRunning(false);

    if (currentItem) {
      onSelect(currentItem, { fromStagesEffect: true });
    }
  }, [stages]);

  const updateStatus = async (id, status, isNaChangeAllowed) => {
    if (isNaChangeAllowed) {
      return skipUpliftStatus(id, status);
    }

    const item = (stages || []).find((s) => s.id === id);
   
    const isNa =
      id === 1 && status === "success"
        ? true
        : item?.status == null ||
          item.status === "" ||
          String(item.status).trim().toLowerCase() === "n/a" ||
          String(item.status).trim().toLowerCase() === "skipped" ||
           String(item.status).trim().toLowerCase() === "skipped_with_uplift" ||
          String(item.status).trim().toLowerCase() === "skipped_without_uplift";

    if (isNa) {
      setLoading(true);
      try {
        const response = await statusUpdate({
          s2dStoryId,
          id,
          status,
        });

        if (response) {
          await handleStoryDetails({
            item_id: storyIdValue,
            emailId,
            s2d_work_items_sr_no,
            s2d_story_sr_no: s2dStoryId,
          });
          setLoading(false);
          return true;
        }
        setLoading(false);
        return false;
      } catch (err) {
        console.error("Status update failed:", err);
        setLoading(false);
        return false;
      }
    }

    onSelect(item);
    return true;
  };

  const skipUpliftStatus = async (id, status) => {
    setLoading(true);

    try {
      await handleStoryDetails({
        item_id: storyIdValue,
        emailId,
        s2d_work_items_sr_no,
        s2d_story_sr_no: s2dStoryId,
      });
      return true;
    } catch (err) {
      console.error("Story details update failed:", err);
      return false;
    } finally {
      setLoading(false);
    }
  };


  const stepperStatus = getCurrentStepperStatus();
  const hasStorySelected = selectedStory && selectedStory.length !== 0;
  const showTopErrorBanner =
    errorMsg.length > 0 && stepperStatus !== STAGE_STATUSES.FAILED;

  return (
    <Box sx={ROOT_SX}>
      <LoaderOverlay loading={loading} />

      <Box>
        <S2DTreeView
          data={treeData?.data || {}}
          onSelectStory={handleClickStory}
        />
      </Box>

      <Box sx={CONTENT_PANEL_SX}>
        {hasStorySelected ? (
          <Box
            sx={{
              marginTop: expandStepper ? "2vh" : "0vh",
              display: "flex",
              flexDirection: "column",
              flex: 1,
              minHeight: 0,
            }}
          >
            <Box>
              {expandStepper && (
                <Box>
                  <StageStepper
                    stages={stages}
                    current={current}
                    completed={completed}
                    onSelect={onSelect}
                  />
                </Box>
              )}
              <Box
                sx={{
                  width: "100%",
                  display: "flex",
                  justifyContent: "center",
                }}
              >
                <IconButton
                  onClick={() => dispatch(setExpandStepper(!expandStepper))}
                  sx={{
                    // height: '2px',
                    background: "#fff",
                    zIndex: 10,
                    "&:hover": { background: "#f5f5f5" },
                  }}
                >
                  {expandStepper ? <ExpandLessIcon /> : <ExpandMoreIcon />}
                </IconButton>
              </Box>
            </Box>

            {showTopErrorBanner ? (
              <Box sx={CENTERED_BOX_SX}>
                <Typography variant="body2" color="text.secondary">
                  {errorMsg?.trim() ? (
                    <span style={{ color: "#DC2626" }}>{errorMsg}</span>
                  ) : (
                    "Select a Story ID to view details"
                  )}
                </Typography>
              </Box>
            ) : (
              <Box
                sx={{
                  flex: 1,
                  minHeight: 0,
                  display: "flex",
                  flexDirection: "column",
                  overflowY: "auto",
                  // minHeight: 0,
                }}
              >
                <StageContent
                  status={stepperStatus}
                  current={current}
                  enabledStandards={enabledStandards}
                  selected={selected}
                  setSelected={setSelected}
                  handleStart={handleStart}
                  running={running}
                  selectedStory={selectedStory}
                  logs={logs}
                  isError={isError}
                  scorerResponse={scorerResponse}
                  errorMsg={errorMsg}
                  expandStepper={expandStepper}
                  impactedPathFlag={impactedPathFlag}
                  setImpactedPathFlag={setImpactedPathFlag}
                  nfrsFlag={nfrsFlag}
                  setNfrsFlag={setNfrsFlag}
                  updateStatus={updateStatus}
                  inputResponse={inputResponse}
                  storyIdValue={storyIdValue}
                  emailId={emailId}
                  s2dStoryId={s2dStoryId}
                  isTestCasesEditable={isTestCasesEditable}
                  isTestIdeasEditable={isTestIdeasEditable}
                  isScorerSkipUpliftAllowed={isScorerSkipUpliftAllowed}
                  isEnrichmentSkipUpliftAllowed={isEnrichmentSkipUpliftAllowed}
                  isEnrichmentSkipped={isEnrichmentSkipped}
                  selectedPlatformName={selectedPlatformName}
                />
              </Box>
            )}
          </Box>
        ) : (
          <EmptyState errorMsg={errorMsg} />
        )}
      </Box>
    </Box>
  );
}
