import { Button } from "@mui/material";
import React from "react";

const buttonDetails = {
    0: [],
    "Scoring Agent": ['Enhance User Story', 'Generate Test Case'],
    "Enhancement/Uplift Agent": ['Update JIRA', 'Generate Test Cases'],
    "Test Case Generation Agent": ['Generate BDD'],
    "BDD Generation Agent": ['Proceed To Execute'],
    "Execution Engine": [""]
}

const ButtonList = ({ id = 0, dynamicButtonClick, margin }) => {
    return (
        <div style={{ display: "flex", gap: "10px", marginTop: margin }}>
            {(buttonDetails[id] || []).map((item, index) => (
                <Button
                    key={index}
                    sx={{
                        padding: "1px 20px",
                        borderRadius: "24px !important",
                        border: index <= 1 ? "1.5px solid #0B4B99" : '',
                        backgroundColor: index === 0 ? "#0B4B99" : index === 1 ? "white" : '',
                        color: index === 0 ? "white" : "#0B4B99",
                        fontSize: "12px",
                        cursor: "pointer",
                        outline: "none",
                    }}
                    onClick={() => dynamicButtonClick(id, item)}
                >
                    {item}
                </Button>
            ))}
        </div>
    );
};

export default ButtonList;
