export const stageConfig = {
    0: { label: "Assessment", sub: "Standards & Quality Gate" },
    1: { label: "Enrichment", sub: "Impact Analysis · ACs · Structure Upliftment" },
    2: { label: "Test Ideas", sub: "Scenario Matrix" },
    3: { label: "Test Cases", sub: "TC · Risk Scoring · Reuse · Execution Planner" },
    4: { label: "BDD", sub: "Gherkin Feature Files" },
    5: { label: "Report", sub: "Key Insights" },
};

export const buildStages = (apiData, s2d_story_sr_no) => {
    const apiMap = new Map(apiData.map(item => [Number(item.step_order), item]));

    return Object.keys(stageConfig).map((id) => {
        const numericId = Number(id);
        const apiItem = apiMap.get(numericId);

        return {
            id: numericId,
            label: stageConfig[numericId].label,
            sub: stageConfig[numericId].sub,
            status: ["na", "n/a"].includes((apiItem?.step_status || "").toLowerCase())
                ? "N/A"
                : (apiItem?.step_status ?? "N/A"),
            response: apiItem?.response ?? [],
            input: apiItem?.input ?? [],
            s2d_story_sr_no: s2d_story_sr_no || "",
            taskId: apiItem?.task_id || ""
        };
    });
};

