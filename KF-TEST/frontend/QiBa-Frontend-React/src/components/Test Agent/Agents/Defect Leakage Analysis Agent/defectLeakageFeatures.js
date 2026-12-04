export const convertStepsToNodeData = (response) => {
    console.log({ response })
    const steps = response.steps;

    if (!steps) return [];

    return Object.keys(steps).map((key, index) => {
        const step = steps[key];

        return {
            id: (index + 1).toString(),
            title: `Step ${index + 1} : ${step?.display_name || formatStepName(key)}`,
            description: step.state || "Unknown"
        };
    });
};


export const formatStepName = (name) => {
    return name
        .split("_")
        .map(word => word.charAt(0).toUpperCase() + word.slice(1))
        .join(" ");
};
