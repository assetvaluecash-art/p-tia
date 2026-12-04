import React from "react";
import {
    Dialog,
    DialogContent,
} from "@mui/material";

const WorkflowPopup = ({
    open,
    onClose,
    steps
}) => (
    <Dialog
        open={open}
        onClose={() => onClose(false)}
        maxWidth="lg"
        fullWidth
    >
        <DialogContent>
            <div className="dialog-title">
                <h2>
                    Generate test cases from JIRA, Azure, user stories,
                    documents and screenshots using AI.
                </h2>
                <div className="workflow-card">

                    <div className="workflow-left">
                        <h2>AI-powered test case generation made simple</h2>

                        <p>
                            Create comprehensive test cases from requirements,
                            BRDs, user stories, documents and screenshots
                            in just a few steps.
                        </p>
                    </div>

                    <div className="workflow-popup">

                        {steps.map((item, index) => (
                            <React.Fragment key={index}>

                                <div className="step-item">

                                    <div
                                        className={`step-icon popup-icon ${item.className}`}
                                    >
                                        {item.icon}
                                    </div>

                                    <div className="step-title">
                                        {item.title}
                                    </div>

                                    <div className="step-desc">
                                        {item.desc}
                                    </div>

                                </div>

                                {index !== steps.length - 1 && (
                                    <div className="step-line" />
                                )}

                            </React.Fragment>
                        ))}

                    </div>
                </div>
            </div>

        </DialogContent>
    </Dialog>
);

export default WorkflowPopup