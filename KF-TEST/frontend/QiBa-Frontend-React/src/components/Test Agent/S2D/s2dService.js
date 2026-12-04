import getUserDataFromLocalStorage from "../../LocalStorage/localStorageService";
import { buildStages } from "./s2dFeatures";
const BASE_URL = import.meta.env.VITE_AGENT_STREAM_API_URL;
const BASE_URL_KBFABRIC = import.meta.env.VITE_STREAM_API_URL;
const EVAL_FLAG =
    import.meta.env.VITE_SHOW_EVAL_S2D?.trim() === "true";
const BASE_TEMP_URL = import.meta.env.VITE_PULSE;

const DEEP_AGENT_API_BASE_URL = import.meta.env.VITE_DEEP_AGENT_API_BASE_URL;


export const getPlatformId = (platformName, platformMap) => {
    return platformMap.find((item) => item.value === platformName)?.id;
};

export const getJiraDetails = async ({ emailId, itemType, itemId, platformName, toolId }) => {
    try {
        const response = await fetch(
            `${BASE_URL}/s2d/jira/details/type`,
            {
                method: "POST",
                headers: {
                    accept: "application/json",
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${getUserDataFromLocalStorage().authToken}`,
                },
                body: JSON.stringify({
                    user_emailid: emailId,
                    item_type: itemType,
                    item_id: itemId.toLowerCase(),
                    tool_id: toolId,
                    platform_name: platformName
                }),
            }
        );

        if (!response.ok) {
            throw new Error(`Error: ${response.status}`);
        }

        const data = await response.json();
        return data;
    } catch (error) {
        console.error("API Error:", error);
        throw error;
    }
}


export const getAllJiraTableDetails = async (emailId) => {
    try {
        const response = await fetch(
            `${BASE_URL}/s2d/jira/details/db`,
            {
                method: "POST",
                headers: {
                    accept: "application/json",
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${getUserDataFromLocalStorage().authToken}`,
                },
                body: JSON.stringify({
                    user_emailid: emailId,

                }),
            }
        );

        if (!response.ok) {
            throw new Error(`Error: ${response.status}`);
        }

        const data = await response.json();




        return data;
    } catch (error) {
        console.error("API Error:", error);
        throw error;
    }
}

export const getItemHierarchy = async ({
    s2d_work_items_sr_no,
    itemType,
    s2d_story_sr_no
}) => {
    try {
        const response = await fetch(
            `${BASE_URL}/s2d/epic-story/tree`,
            {
                method: "POST",
                headers: {
                    "Accept": "application/json",
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${getUserDataFromLocalStorage().authToken}`,
                },
                body: JSON.stringify({
                    // user_emailid: userEmail,
                    item_type: itemType,
                    s2d_work_items_sr_no,
                    s2d_story_sr_no
                    // item_id: itemId,
                }),
            }
        );

        if (!response.ok) {
            throw new Error(`API Error: ${response.status}`);
        }

        const data = await response.json();
        return data;
    } catch (error) {
        console.error("Error fetching hierarchy:", error);
        throw error;
    }
};


// export const getPlatformDetails = async (emailId) => {
//     try {
//         const response = await fetch(
//             `${BASE_URL}/s2d/platform/details`,
//             {
//                 method: "POST",
//                 headers: {
//                     accept: "application/json",
//                     "Content-Type": "application/json",
//                     "Authorization": `Bearer ${getUserDataFromLocalStorage().authToken}`,
//                 },
//                 body: JSON.stringify({
//                     user_emailid: emailId,

//                 }),
//             }
//         );

//         if (!response.ok) {
//             throw new Error(`Error: ${response.status}`);
//         }

//         const data = await response.json();
//         return data || {};
//     } catch (error) {
//         console.error("API Error:", error);
//         throw error;
//     }
// }

export const getPlatformDetails = async () => {
    try {
        const response = await fetch(
            `${BASE_URL}/integrations/credentials`,
            {
                method: "GET",
                headers: {
                    accept: "application/json",
                    Authorization: `Bearer ${getUserDataFromLocalStorage().authToken}`,
                },
            }
        );

        if (!response.ok) {
            throw new Error(`Error: ${response.status}`);
        }

        const data = await response.json();

        const platformMappings = data?.integrations?.map((item) => {
            const platformName =
                item.integrationTool
            return {
                id: item.integrationCredentialId,
                value: platformName,
                isDefault: item.isDefault,
            };
        });

        const defaultPlatform = platformMappings.find(
            (item) => item.isDefault
        );

        return {
            platforms: platformMappings.map((item) => item.value),
            platformMappings,
            defaultValue: defaultPlatform?.value || "",
            defaultIntegrationCredentialId: defaultPlatform?.id || null,
        };
    } catch (error) {
        console.error("API Error:", error);
        throw error;
    }
};
const asItemArray = (value) =>
    Array.isArray(value) ? value.filter((item) => item && typeof item === "object") : [];

const getNestedWorkItems = (item = {}) => [
    ...asItemArray(item.stories),
    ...asItemArray(item.features),
];

export const getFirstSelectableStory = (epic = {}) => {
    const directStories = asItemArray(epic?.stories);
    if (directStories[0]) return directStories[0];

    for (const feature of asItemArray(epic?.features)) {
        const featureStories = asItemArray(feature?.stories);
        if (featureStories[0]) return featureStories[0];
    }

    return null;
};

export const transformJiraRows = (response = {}) => {
    const rows = asItemArray(response?.data);

    const parseDate = (dateStr) => {
        if (!dateStr) return 0;

        try {
            const normalized = String(dateStr)
                .replace(/(\.\d{3})\d+/, "$1")
                .replace("+00:00", "Z");

            const time = new Date(normalized).getTime();
            return Number.isNaN(time) ? 0 : time;
        } catch {
            return 0;
        }
    };

    const mapItem = (item, index) => {
        if (!item || typeof item !== "object") return null;

        const children = getNestedWorkItems(item)
            .map((child, childIndex) => mapItem(child, childIndex))
            .filter(Boolean);

        return {
            id: index + 1,
            level: item.item_type || "",
            itemId: item.item_id || "",
            status: item.status || "-",
            noOfStories: item?.no_of_stories || 0,
            platform_name: item.platform_name || "",
            s2d_work_items_sr_no: item?.s2d_work_items_sr_no || "",
            s2d_story_sr_no: item?.s2d_story_sr_no || "",
            createdBy: item.created_by || "",
            createdAt: item.created_on || "",
            sourceCreatedOn: item.source_created_on || "",
            children,
        };
    };

    return rows
        .slice()
        .sort((a, b) => parseDate(b?.created_on) - parseDate(a?.created_on))
        .map((item, index) => mapItem(item, index))
        .filter(Boolean);
};

// export const getStoryDetails = async ({ emailId, itemId, }) => {
//     try {
//         const response = await fetch(
//             `${BASE_URL}/s2d/get_details_for_stepper_api`,
//             {
//                 method: "POST",
//                 headers: {
//                     accept: "application/json",
//                     "Content-Type": "application/json",
//                     "Authorization": `Bearer ${getUserDataFromLocalStorage().authToken}`,
//                 },
//                 body: JSON.stringify({
//                     user_emailid: emailId,
//                     item_id: itemId,
//                 }),
//             }
//         );

//         if (!response.ok) {
//             throw new Error(`Error: ${response.status}`);
//         }

//         const data = await response.json();
//         const status = buildStages(data?.status);
//         return { ...data, status }
//     } catch (error) {
//         console.error("API Error:", error);
//         throw error;
//     }
// }
export const getStoryDetails = async ({ s2d_work_items_sr_no, s2d_story_sr_no }) => {
    try {
        const response = await fetch(
            `${BASE_URL}/s2d/stepper`,
            {
                method: "POST",
                headers: {
                    accept: "application/json",
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${getUserDataFromLocalStorage().authToken}`,
                },
                body: JSON.stringify({
                    s2d_work_items_sr_no,
                    s2d_story_sr_no,
                }),
            }
        );

        if (!response.ok) {
            throw new Error(`Error: ${response.status}`);
        }

        const data = await response.json();


        const status = buildStages(
            data?.data?.s2d_stepper_details,
            s2d_story_sr_no
        );

        return { ...data, status };
    } catch (error) {
        console.error("API Error:", error);
        throw error;
    }
};

export const getDetailsFromIdStatus = async (data) => {
    const { id } = data
    try {
        const response = await fetch(
            `${BASE_URL}/s2d/status/details`,
            {
                method: "POST",
                headers: {
                    accept: "application/json",
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${getUserDataFromLocalStorage().authToken}`,
                },
                body: JSON.stringify({
                    user_emailid: id,
                }),
            }
        );

        if (!response.ok) {
            throw new Error(`Error: ${response.status}`);
        }

        const data = await response.json();
        const taskID = data || {}
        return taskID
    } catch (error) {
        // console.error("API Error:", error);
        // throw error;
        // return "abc1234556"
        return {
            "userStoryTitle": "Place Mutual Fund Order with Scheme Minimum Investment Validation",
            "userStoryDescription": "As a Retail Banking Customer, I want to place a Mutual Fund order through the MF module only if the selected scheme allows a minimum investment of USD 1,000, so that I can invest in mutual funds that meet the scheme-specific investment thresholds.\nBusiness Value:\nEnables customer-centric, compliant, and efficient mutual fund investment by validating minimum investment thresholds, reducing manual exception handling, and improving order accuracy and transparency.\nAcceptance Criteria:\nID \nText \nAC1 \nGiven a scheme is selected and the investment amount entered is less than USD 1,000, when the order is submitted, then the system blocks the order and displays a validation error message. \nAC2 \nGiven a scheme is selected and the investment amount entered is USD 1,000 or more, when the order is submitted, then the system accepts the order and routes it to the fund house. \nAC3 \nGiven an order is successfully routed, when the order status is queried in the MF portfolio view, then the status is displayed as \"Authorised\". \nAC4 \nGiven the scheme master service is temporarily unavailable, when the user attempts to submit an order, then the system displays a service-unavailable error and does not submit the order. \nAC5 \nGiven the investment amount entered is exactly USD 1,000, when the order is submitted, then the system accepts the order and proceeds to routing.",
            "investScorecard": {
                "independent": {
                    "verdict": "COMPLIANT",
                    "observation": "EVIDENCE: \"As a Retail Banking Customer, I want to place a Mutual Fund order through the MF module\" RULE: \"INVEST.Independent\" REASONING: \"The story makes no reference to another story, epic, or prerequisite, indicating it can be delivered on its own.\" IMPACT: \"Allows the team to plan and execute this story in isolation, improving predictability and reducing integration risk.\""
                },
                "negotiable": {
                    "verdict": "COMPLIANT",
                    "observation": "EVIDENCE: \"The acceptance criteria are written in GWT style, focusing on expected behavior rather than technical details.\" RULE: \"INVEST.Negotiable\" REASONING: \"The story does not prescribe specific API contracts or implementation details, leaving room for refinement during backlog grooming.\" IMPACT: \"Promotes flexibility in design choices and eases adjustment of scope or technical approach during development.\""
                },
                "valuable": {
                    "verdict": "COMPLIANT",
                    "observation": "EVIDENCE: \"Business Value: Enables customer-centric, compliant, and efficient mutual fund investment by validating minimum investment thresholds.\" RULE: \"INVEST.Valuable\" REASONING: \"The story explicitly states a measurable business benefit.\" IMPACT: \"Provides clear justification for prioritization.\""
                },
                "estimable": {
                    "verdict": "COMPLIANT",
                    "observation": "EVIDENCE: \"AC1 and AC5 define precise boundaries.\" RULE: \"INVEST.Estimable\" REASONING: \"The acceptance criteria define expected behaviors.\" IMPACT: \"Enables accurate sprint planning.\""
                },
                "small": {
                    "verdict": "COMPLIANT",
                    "observation": "EVIDENCE: \"The story focuses on placing a single Mutual Fund order.\" RULE: \"INVEST.Small\" REASONING: \"The scope is limited.\" IMPACT: \"Facilitates completion within a single iteration.\""
                },
                "testable": {
                    "verdict": "COMPLIANT",
                    "observation": "EVIDENCE: \"AC1 states expected behavior clearly.\" RULE: \"INVEST.Testable\" REASONING: \"Acceptance criteria are measurable.\" IMPACT: \"Guarantees objective verification.\""
                },
                "verdict": "COMPLIANT"
            },
            "isoScorecard": {
                "clarity": { "level": 5 },
                "completeness": { "level": 5 },
                "feasibility": { "level": 5 },
                "traceability": { "level": 4 },
                "consistency": { "level": 5 },
                "testability": { "level": 5 },
                "validation": { "level": 5 },
                "correctness": { "level": 5 },
                "review": { "level": 5 },
                "overallLevel": 4
            },
            "summary": [
                "All INVEST dimensions are COMPLIANT, indicating a well-structured user story.",
                "ISO assessment shows high quality with overall level 4.",
                "No hard stops detected; the story is ready to proceed."
            ],
            "investRecommendations": ["ir1", "ir2"],
            "isoRecommendations": ["iso1", "iso2"],
            "userInterventionRequired": [
                {
                    "area": "Small",
                    "type": "INVEST",
                    "reason": "Story decomposition is outside agent scope. The story covers multiple functional areas: minimum investment validation, order acceptance, NAV calculation before and after cut‑off, and higher‑minimum scheme scenario. A Product Owner should consider splitting into separate stories.",
                    "current_value": "GAPS"
                },
                {
                    "area": "Review",
                    "type": "ISO/ISTQB",
                    "reason": "Improving the Review score requires evidence of formal stakeholder review or peer review sign‑off, which is a stakeholder activity outside the agent’s scope.",
                    "current_value": 2
                }
            ]
        }
    }
}

// export const startStreaming = async ({

//     body,
//     token,
//     onMessage,
//     onComplete,
//     onError,
// }) => {
//     try {
//         const response = await fetch(`${BASE_URL}/s2d/get_details_for_stepper_api123`, {
//             method: "POST",
//             headers: {
//                 "Content-Type": "application/json",
//                 Authorization: `Bearer ${getUserDataFromLocalStorage().authToken}`,
//             },
//             body: JSON.stringify(body),
//         });

//         if (!response.body) throw new Error("No stream available");

//         const reader = response.body.getReader();
//         const decoder = new TextDecoder("utf-8");

//         let buffer = "";

//         while (true) {
//             const { done, value } = await reader.read();

//             if (done) break;

//             buffer += decoder.decode(value, { stream: true });

//             // Split SSE messages
//             const parts = buffer.split("\n\n");

//             for (let i = 0; i < parts.length - 1; i++) {
//                 const chunk = parts[i];

//                 const eventLine = chunk.split("\n").find((l) => l.startsWith("event:"));
//                 const dataLine = chunk.split("\n").find((l) => l.startsWith("data:"));

//                 if (!dataLine) continue;

//                 const eventType = eventLine?.replace("event:", "").trim();
//                 const data = JSON.parse(dataLine.replace("data:", "").trim());

//                 if (eventType === "progress") {
//                     onMessage(data);
//                 }

//                 if (eventType === "complete") {
//                     onComplete(data);
//                 }
//             }

//             buffer = parts[parts.length - 1];
//         }
//     } catch (err) {
//         onError(err);
//     }
// };


// export const startStreaming = async ({
//     user_emailid,
//     item_id,
//     id,
//     token,
//     invest_flag, istqb_flag, iso_flag, mode_of_exe, s2d_work_items_sr_no, s2d_story_sr_no,
//     onMessage,
//     onComplete,
//     onError,
// }) => {
//     try {
//         // const url = `${BASE_URL}/s2d/stream_api?user_emailid=${encodeURIComponent(
//         //     user_emailid
//         // )}&item_id=${encodeURIComponent(item_id)}&invest_flag=${invest_flag}&istqb_flag=${istqb_flag}&iso_flag=${iso_flag}&mode_of_exe=${mode_of_exe}&agent_id=${id}`;
//         const url = `${BASE_URL}/s2d/stream_api?s2d_work_items_sr_no=${encodeURIComponent(
//             s2d_work_items_sr_no
//         )}&s2d_story_sr_no=${encodeURIComponent(s2d_story_sr_no)}&invest_flag=${invest_flag}&istqb_flag=${istqb_flag}&iso_flag=${iso_flag}&mode_of_exe=${mode_of_exe}&agent_id=${id}`;


//         const response = await fetch(url, {
//             method: "GET",
//             headers: {
//                 accept: "application/json",
//                 ...(token && { Authorization: `Bearer ${token}` }),
//             },
//         });

//         if (!response.body) throw new Error("No stream available");

//         const reader = response.body.getReader();
//         const decoder = new TextDecoder("utf-8");

//         let buffer = "";

//         while (true) {
//             const { done, value } = await reader.read();

//             if (done) break;

//             buffer += decoder.decode(value, { stream: true });

//             const parts = buffer.split("\n\n");

//             for (let i = 0; i < parts.length - 1; i++) {
//                 const chunk = parts[i];

//                 const lines = chunk.split("\n");

//                 const eventLine = lines.find((l) => l.startsWith("event:"));
//                 const dataLine = lines.find((l) => l.startsWith("data:"));

//                 if (!dataLine) continue;

//                 let data;
//                 try {
//                     data = JSON.parse(dataLine.replace("data:", "").trim());
//                 } catch {
//                     continue; // skip invalid JSON
//                 }

//                 const eventType = eventLine?.replace("event:", "").trim();

//                 if (eventType === "progress") {
//                     onMessage?.(data);
//                 } else if (eventType === "complete") {
//                     onComplete?.(data);
//                 }
//             }

//             buffer = parts[parts.length - 1];
//         }
//     } catch (err) {
//         onError?.(err);
//     }
// };
export const startMockStreaming = async ({
    onMessage,
    onComplete,
    onError,
}) => {
    try {
        const mockEvents = [
            { status: "started" },
            { status: "preprocess_started" },
            { status: "preprocess_completed" },
            { status: "scoring_started" },
            { status: "scoring_progress", progress: 50 },
            { status: "scoring_progress", progress: 90 },
        ];

        for (let i = 0; i < mockEvents.length; i++) {
            await new Promise((res) => setTimeout(res, 800));

            onMessage(mockEvents[i]);
        }

        // simulate complete event
        await new Promise((res) => setTimeout(res, 800));

        onComplete({
            status: "completed",
            result: { scorer_result: "mock_scorer_response" },
        });
    } catch (err) {
        onError(err);
    }
};




export const getViewDetails = async (
    data,
    emailId,
    selectedStory,
    s2d_work_items_sr_no,
    s2d_story_sr_no,
    step_order
) => {




    try {
        const response = await fetch(
            `${BASE_URL}/s2d/stepper/details`,
            {
                method: "POST",
                headers: {
                    accept: "application/json",
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${getUserDataFromLocalStorage().authToken}`,
                },
                body: JSON.stringify({
                    s2d_story_sr_no,
                    step_order,
                }),
            }
        );

        if (!response.ok) {
            throw new Error(`Error: ${response.status}`);
        }

        const data = await response.json();
        return data;
    } catch (error) {
        console.error("View API Error:", error);
        throw error;
    }
};

export const startStreaming = async ({
    agent_id,
    user_emailid,
    invest_flag,
    istqb_flag,
    iso_flag,
    impacted_path_flag,
    nfrs_flag,
    s2d_story_sr_no,
    mode_of_exe,
    reuse_test_case_flag,
    ref_test_case_id,
    onMessage,
    onComplete,
    onError,
    automation_tool,
}) => {
    try {
        const url = `${BASE_URL}/s2d/orchestrator`;


        const formData = new FormData();

        const payload = {
            agent_id,
            user_emailid,
            s2d_story_sr_no,
            mode_of_exe,
            eval_flag: EVAL_FLAG,
        };

        if (agent_id == 0) {
            payload.invest_flag = invest_flag;
            payload.istqb_flag = istqb_flag;
            payload.iso_flag = iso_flag;
        }

        if (agent_id == 1) {
            payload.impacted_path_flag = impacted_path_flag;
            payload.nfrs_flag = nfrs_flag;
        }
        if (agent_id == 3) {
            payload.reuse_test_case_flag = reuse_test_case_flag;
            payload.ref_test_case_id = ref_test_case_id;
        }
        if (agent_id == 4) {
            payload.automation_tool = automation_tool;
        }


        Object.entries(payload).forEach(([key, value]) => {
            if (value !== undefined && value !== null) {
                formData.append(key, value);
            }
        });

        const response = await fetch(url, {
            method: "POST",
            headers: {
                Authorization: `Bearer ${getUserDataFromLocalStorage().authToken}`,
                Accept: "text/event-stream",
            },
            body: formData,
        });

        if (!response.ok) {
            const text = await response.text().catch(() => "");
            throw new Error(text || `HTTP ${response.status}`);
        }

        if (!response.body) throw new Error("No stream available");

        const reader = response.body.getReader();
        const decoder = new TextDecoder("utf-8");

        let buffer = "";

        while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            buffer += decoder.decode(value, { stream: true });

            const events = buffer.split(/\r?\n\r?\n/);

            for (let i = 0; i < events.length - 1; i++) {
                const rawEvent = events[i].trim();
                if (!rawEvent) continue;

                const lines = rawEvent.split(/\r?\n/);
                const eventLine = lines.find((l) => l.startsWith("event:"));
                const dataLines = lines.filter((l) => l.startsWith("data:"));

                if (!dataLines.length) continue;

                const eventType = eventLine?.replace("event:", "").trim();

                const rawData = dataLines
                    .map((line) => line.replace("data:", "").trim())
                    .join("");

                let data;
                try {
                    data = JSON.parse(rawData);
                } catch (e) {
                    console.log("SSE JSON parse failed:", rawData);
                    continue;
                }

                if (eventType === "response") {
                    onComplete?.(data);
                } else {
                    onMessage?.(data);
                }
            }

            buffer = events[events.length - 1];
        }
    } catch (err) {
        onError?.(err);
    }
};

export const statusUpdate = async ({ s2dStoryId, id, status }) => {
    try {
        const response = await fetch(
            `${BASE_URL}/s2d/status/switch`,
            {
                method: "POST",
                headers: {
                    accept: "application/json",
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${getUserDataFromLocalStorage().authToken}`,
                },
                body: JSON.stringify({
                    s2d_story_sr_no: s2dStoryId,
                    agent_id: id.toString(),
                    status_to_be: status.toLowerCase(),
                }),
            }
        );

        if (!response.ok) {
            throw new Error(`Error: ${response.status}`);
        }

        const data = await response.json();
        return data;
    } catch (error) {
        console.error("API Error:", error);
        throw error;
    }
}


export const getInputDetails = async ({ s2dStoryId, id, emailId }) => {
    try {
        const response = await fetch(
            `${BASE_URL}/s2d/uplift/input/${s2dStoryId}?agent_id=${id}&user_emailid=${emailId}`,
            {
                method: "GET",
                headers: {
                    accept: "application/json",
                    Authorization: `Bearer ${getUserDataFromLocalStorage().authToken}`,
                },
            }
        );

        if (!response.ok) {
            throw new Error(`Error: ${response.status}`);
        }

        const data = await response.json();
        return data?.data || {};
    } catch (error) {
        console.error("API Error:", error);
        throw error;
    }
};

export const saveInputDetails = async ({
    s2dStorySrNo,
    emailId,
    data,
    agent_id
}) => {
    try {
        const response = await fetch(
            `${BASE_URL}/s2d/uplift/save`,
            {
                method: "POST",
                headers: {
                    accept: "application/json",
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${getUserDataFromLocalStorage().authToken}`,
                },
                body: JSON.stringify({
                    s2d_story_sr_no: s2dStorySrNo,
                    user_emailid: emailId,
                    data: agent_id === 2 && io_direction === "test_idea_input"
                        ? rows
                        : {
                            test_scenarios: rows,
                        },
                    agent_id,
                }),
            }
        );

        if (!response.ok) {
            throw new Error(`HTTP error! Status: ${response.status}`);
        }

        return await response.json();
    } catch (error) {
        console.error("Error saving input details:", error);
        throw error;
    }
};

export const saveTestScenarios = async ({
    s2dStorySrNo,
    emailId,
    rows,
    agent_id,
    io_direction
}) => {
    try {
        const response = await fetch(
            `${BASE_TEMP_URL}/s2d/uplift/save`,
            {
                method: "POST",
                headers: {
                    accept: "application/json",
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${getUserDataFromLocalStorage().authToken}`,
                },
                body: JSON.stringify({
                    s2d_story_sr_no: s2dStorySrNo,
                    user_emailid: emailId,
                    data: agent_id === 2 && io_direction === "test_idea_input"
                        ? rows
                        : {
                            test_scenarios: rows,
                        },
                    agent_id,
                    io_direction
                }),
            }
        );

        if (!response.ok) {
            throw new Error(`Error: ${response.status}`);
        }

        const data = await response.json();
        return data;
    } catch (error) {
        console.error("API Error:", error);
        throw error;
    }
};

export const pushToJira = async ({
    storyId,
    s2dStorySrNo,
    itemType = "story",
    platformName,
    emailId,
}) => {
    try {
        const response = await fetch(
            `${BASE_URL}/s2d/test-cases/push-to-platform`,

            {
                method: "POST",
                headers: {
                    accept: "application/json",
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${getUserDataFromLocalStorage().authToken}`,
                },
                body: JSON.stringify({
                    story_id: String(storyId ?? ""),
                    s2d_story_sr_no: s2dStorySrNo,
                    item_type: "story",
                    platform_name: platformName,
                    email_id: emailId,
                }),
            }
        );

        if (!response.ok) {
            throw new Error(`Error: ${response.status}`);
        }

        const data = await response.json();
        return data;
    } catch (error) {
        console.error("API Error:", error);
        throw error;
    }
};


export const getKBFabricInsights = async (insightId = null) => {
    try {
        const response = await fetch(
            `${BASE_URL_KBFABRIC}/get_kbfabric_insights`,
            {
                method: "POST",
                headers: {
                    accept: "application/json",
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${getUserDataFromLocalStorage().authToken}`,
                },
                body: JSON.stringify({
                    insight_id: insightId,
                }),
            }
        );

        if (!response.ok) {
            throw new Error(`Error: ${response.status}`);
        }

        return await response.json();
    } catch (error) {
        console.error("Error fetching KB Fabric insights:", error);
        throw error;
    }
};



export const uploadSaveTCReference = async ({
    file,
    file_foreign_id,
    file_foreign_type,
    created_by,
}) => {
    try {
        const extension = file.name.includes(".")
            ? `.${file.name.split(".").pop().toLowerCase()}`
            : "";


        const formData = new FormData();

        if (
            file_foreign_type === "s2d_v2_test_case_reference_file" ||
            file_foreign_type === "s2d_v2_bdd_context_file"
        ) {
            const module_details =
                file_foreign_type === "s2d_v2_test_case_reference_file"
                    ? "s2d_v2_test_case_agent_step_file_upload"
                    : "s2d_v2_bdd_agent_step_file_upload";

            formData.append("module_details", module_details);
        }



        formData.append("file", file);
        formData.append("file_foreign_id", file_foreign_id);
        formData.append("file_foreign_type", file_foreign_type);
        formData.append("file_name", file.name);
        formData.append("mime_type", extension);
        formData.append("file_size", file.size);
        formData.append("created_by", created_by);

        const response = await fetch(
            `${BASE_TEMP_URL}	/pulse/files/upload`,
            {
                method: "POST",
                headers: {
                    Authorization: `Bearer ${getUserDataFromLocalStorage().authToken}`,
                },
                body: formData,
            }
        );

        const data = await response.json();

        if (!response.ok) {
            throw {
                status: response.status,
                data,
            };
        }

        return data;
    } catch (error) {
        console.error("TC Reference Upload Error:", error);
        throw error;
    }
};



export const deleteCentralizedFile = async (file_id) => {
    try {
        const response = await fetch(
            `${BASE_TEMP_URL}/pulse/files/delete/${file_id}`,
            {
                method: "DELETE",
                headers: {
                    Authorization: `Bearer ${getUserDataFromLocalStorage().authToken}`,
                },
            }
        );

        if (!response.ok) {
            return false;
        }

        return true;
    } catch (error) {
        console.error("Delete File Error:", error);
        return false;
    }
};

export const getEvaluationReport = async (eval_id, url = '/s2d/get_eval_response_api') => {
    try {
        const baseUrl = url == '/s2d/get_eval_response_api' ? BASE_TEMP_URL : DEEP_AGENT_API_BASE_URL
        const body = { [url == '/s2d/get_eval_response_api' ? 'eval_id' : 'message_id']: eval_id }
        console.log(baseUrl, url);

        const response = await fetch(
            `${baseUrl}${url}`,
            {
                method: "POST",
                headers: {
                    accept: "application/json",
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${getUserDataFromLocalStorage().authToken}`,
                },
                body: JSON.stringify(
                    body
                ),
            }
        );

        if (!response.ok) {
            throw new Error(`Error: ${response.status}`);
        }

        const data = await response.json();
        return data || {};
    } catch (error) {
        console.error("API Error:", error);
        throw error;





    }
}

export const saveSkipUplift = async ({
    s2dStorySrNo,
    skipUplift,
    currentStepOrder
}) => {
    try {
        const response = await fetch(
            `${BASE_TEMP_URL}/s2d/uplift/skip`,
            {
                method: "POST",
                headers: {
                    accept: "application/json",
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${getUserDataFromLocalStorage().authToken}`,
                },
                body: JSON.stringify({
                    s2d_story_sr_no: s2dStorySrNo,
                    skip_uplift: skipUplift,
                    current_step_order: currentStepOrder
                }),
            }
        );

        if (!response.ok) {
            throw new Error(`Error: ${response.status}`);
        }

        const data = await response.json();
        return data;
    } catch (error) {
        console.error("API Error:", error);
        throw error;
    }
};

// Hardcoded fulfill endpoint for Test Data column (temporary)
export const fulfillTestData = async (intent) => {
    try {
        const response = await fetch("http://192.168.59.11:5050/api/fulfill", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
            },
            body: JSON.stringify({
                project_key: "9afa2c3c-a776-4656-8d1b-6e885bce4ec4",
                intent,
            }),
        });

        if (!response.ok) {
            throw new Error(`Error: ${response.status}`);
        }

        return await response.json();
    } catch (error) {
        console.error("Fulfill Test Data API Error:", error);
        throw error;
    }
};
