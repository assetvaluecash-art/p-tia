
export const extractObservationData = (text) => {
    const evidenceMatch = text.match(/EVIDENCE:\s*(.*?)\s*(?=RULE:|REASONING:|IMPACT:|$)/s);
    const ruleMatch = text.match(/RULE:\s*(.*?)\s*(?=EVIDENCE:|REASONING:|IMPACT:|$)/s);
    const reasoningMatch = text.match(/REASONING:\s*(.*?)\s*(?=EVIDENCE:|RULE:|IMPACT:|$)/s);
    const impactMatch = text.match(/IMPACT:\s*(.*?)\s*(?=EVIDENCE:|RULE:|REASONING:|$)/s);

    return {
        evidence: evidenceMatch?.[1]?.trim() || "N/A",
        invest: ruleMatch?.[1]?.trim() || "N/A",
        reasoning: reasoningMatch?.[1]?.trim() || "N/A",
        impact: impactMatch?.[1]?.trim() || "N/A"
    };
}

