import React from "react";
import { Box } from "@mui/material";
import AllPromptsSearch from "./AllPromptsSearch";
import FilterChips from "./FilterChips";
import FilterDropdowns from "./FilterDropdowns";
import EditableCards from "./EditableCards";
import SavePromptModal from "./Popup Modal/SavePromptModal";
import { useSelector } from "react-redux";
import { setIsCreateModalOpen } from "./promptsLibrarySlice";

export default function PromptLibrary({
  allowWrapper = true,
  source = "/chatDeepResearch",
}) {
  const { isCreateModalOpen } = useSelector((state) => state.promptsManager);
  const {
    open,
    visibility,
    title,
    testingPhase,
    testingType,
    persona,
    desc,
    tags,
    heading,
    status,
    promptId,
  } = isCreateModalOpen;
  return (
    <Box
      className={allowWrapper ? "wrapper" : undefined}
      sx={{
        fontSize: "0.975rem",
        fontFamily: "'DM Sans', system-ui, sans-serif !important",
        "& *": { fontFamily: "'DM Sans', system-ui, sans-serif !important" },
      }}
    >
      <AllPromptsSearch comp="promptLibrary" />
      <div className="d-flex align-items-start mb-2">
        <div className="flex-grow-1" style={{ flexBasis: "60%" }}>
          <FilterChips comp="promptLibrary" />
        </div>
        <div
          style={{
            flexBasis: "40%",
            display: "flex",
            justifyContent: "flex-end",
          }}
        >
          <FilterDropdowns comp="promptLibrary" />
        </div>
      </div>
      <div style={{ maxWidth: "100%" }}>
        <EditableCards allowWrapper={allowWrapper} source={source} />
      </div>
      <SavePromptModal
        open={open}
        onClose={setIsCreateModalOpen}
        visibility={visibility}
        title={title}
        testingType={testingType}
        testingPhase={testingPhase}
        persona={persona}
        desc={desc}
        tags={tags}
        heading={heading}
        status={status}
        promptId={promptId}
      />
    </Box>
  );
}
