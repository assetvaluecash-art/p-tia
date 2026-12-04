import React from "react";

const RelationshipRiskTable = () => {
    const data = [
        { relationship: "DEPENDS_ON", riskWeight: 1.0, meaning: "Direct functional dependency; most sensitive to change." },
        { relationship: "AFFECTS", riskWeight: 1.0, meaning: "Change propagates directly into the target area." },
        { relationship: "CALLS", riskWeight: 0.9, meaning: "Programmatic invocation; slightly less risk than a hard dependency." },
        { relationship: "ALIGNS_WITH", riskWeight: 0.7, meaning: "Conceptual or business alignment; moderate risk." },
        { relationship: "SATISFIES", riskWeight: 0.6, meaning: "Fulfills a requirement but can often tolerate minor changes." },
        { relationship: "AFTER", riskWeight: 0.5, meaning: "Sequential relationship; breakage likely only in process timing." },
        { relationship: "VALIDATED_BY", riskWeight: 0.5, meaning: "Link to tests; signals coverage, not dependency." },
        { relationship: "MITIGATED_BY", riskWeight: -0.6, meaning: "Reduces overall risk (negative weight indicates mitigation)." },
    ];

    return (
        <table style={{ borderCollapse: "collapse", width: "100%" }}>
            <thead>
                <tr>
                    <th style={headerCellStyle}>Relationship</th>
                    <th style={headerCellStyle}>Risk Weight</th>
                    <th style={headerCellStyle}>Meaning</th>
                </tr>
            </thead>
            <tbody>
                {data.map((row, index) => (
                    <tr key={index}>
                        <td style={cellStyle}>{row.relationship}</td>
                        <td
                            style={{
                                ...cellStyleRiskWeight,
                                color: row.riskWeight < 0 ? "green" : "red",
                                fontWeight: 600,
                            }}
                        >
                            {row.riskWeight.toFixed(2)}
                        </td>
                        <td style={cellStyle}>{row.meaning}</td>
                    </tr>
                ))}
            </tbody>
        </table>
    );
};



const headerCellStyle = {
    border: "1px solid #999",
    padding: "8px 10px",
    textAlign: "left",
    fontWeight: "bold",
};

const cellStyle = {
    border: "1px solid #999",
    padding: "6px 8px",
    textAlign: "left",
};

const cellStyleRiskWeight = {
    border: "1px solid #999",
    padding: "6px 8px",
    textAlign: "right",
}

export default RelationshipRiskTable;
