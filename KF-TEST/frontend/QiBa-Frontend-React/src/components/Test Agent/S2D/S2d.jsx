import React, { useState } from "react";
import { Box, Tooltip, Typography } from "@mui/material";
import { ReactSVG } from "react-svg";
// import back from '../../../assets/back.svg';
import { setSelectedTestAgentDetails } from "../testAgentSlice";
import back from "../../../assets/back.svg";
import { getItemHierarchy } from "./s2dService";
import LoaderOverlay from "../../../common/LoaderOverlay";
import { useDispatch, useSelector } from "react-redux";
import S2DDiagramModal from "./S2DDiagramModal";
import S2DSelection from "./S2DSelection";
import S2DCollapsibleTable from "./S2DCollapsibleTable";
import S2DTreeContainer from "./S2DTreeContainer";
import {
  setSelectedPlatformName,
  setStoryDetails,
  setPlatformOpen,
  setExpandStepper,
} from "./s2dSlice";
import StoryChip from "./StoryChip";
import { setCollapsed } from "../../../common/sidebarSlice";
import { TroubleshootSharp, TroubleshootTwoTone } from "@mui/icons-material";
import ZoomOutMapOutlinedIcon from "@mui/icons-material/ZoomOutMapOutlined";
import ZoomInMapOutlinedIcon from "@mui/icons-material/ZoomInMapOutlined";

export default function S2D({ backToHome = {} }) {
  const [view, setView] = useState("landing");
  const [treeData, setTreeData] = useState([]);
  const [loading, setLoading] = useState(false);
  const { storyId, storyDesc, storySumm, open, expandStepper } = useSelector(
    (state) => state.s2d,
  );
  const { isCollapsed } = useSelector((state) => state.sidebar);
  const dispatch = useDispatch();
  const formatText = (text = "") => {
    if (typeof text !== "string" || !text.trim()) {
      return "";
    }

    return text
      .replace(/_/g, " ")
      .replace(/\b\w/g, (char) => char.toUpperCase());
  };

  const truncateWords = (text = "", limit = 7) => {
    const words = text.split(" ");

    if (words.length <= limit) return text;

    return `${words.slice(0, limit).join(" ")}...`;
  };

  const expandAll = () => {
    dispatch(setPlatformOpen(true));
    dispatch(setExpandStepper(true));
    dispatch(setCollapsed(false));
  };

  const collapseAll = () => {
    dispatch(setPlatformOpen(false));
    dispatch(setExpandStepper(false));
    dispatch(setCollapsed(true));
  };

  return (
    <div
      className="wrapper"
  style={{
    paddingTop: "2px",
    height: "100%",
    width: "100%",
    overflow: "auto",
    scrollbarWidth: "none",
    msOverflowStyle: "none",
  }}
    >
      <Box
        sx={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          fontFamily: "'DM Sans', system-ui, sans-serif !important",

          "& *": {
            fontFamily: "'DM Sans', system-ui, sans-serif !important",
          },
        }}
      >
        <LoaderOverlay loading={loading} />
        <Box
          sx={{
            display: "flex",
            justifyContent: "space-between",
            gap: 1,
            width: "100%",
          }}
        >
          {/* <ReactSVG
                        beforeInjection={(svg) => {
                            svg.setAttribute('style', 'width: 20px; height: 20px; fill: black; stroke: black;');
                        }}
                        className="header-icon cursor-pointer"
                        src={back}
                        style={{ width: "20px", height: "20px" }}
                        onClick={() => {
                            dispatch(setStoryDetails({}))
                            if (view === "tree") {
                                setView("landing");
                            } else {
                                backToHome();
                                dispatch(setSelectedTestAgentDetails({}));
                            }
                        }}
                    /> */}

          {/* Left Section */}
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 1,
              flexShrink: 0,
              zIndex: 1,
              fontSize: "0.9125rem",
            }}
          >
            <Box
              sx={{
                fontWeight: 600,
                display: "flex",
                alignItems: "center",
                gap: 0.5,
                flexWrap: "wrap",
                color: "#1a1a1a",
              }}
            >
              <span
                style={{
                  cursor: "pointer",
                  opacity: 0.5,
                }}
                onClick={() => {
                  backToHome();
                  dispatch(setSelectedTestAgentDetails({}));
                }}
              >
                Agentic Workflows
              </span>

              <span style={{ opacity: 0.5 }}>{">"}</span>

              <span
                onClick={() => setView("landing")}
                style={{
                  cursor: view === "tree" ? "pointer" : "default",
                  opacity: view === "landing" ? 1 : 0.5,
                  color: "#1a1a1a",
                }}
              >
                S2D Search
              </span>

              {view === "tree" && (
                <>
                  <span style={{ opacity: 0.5 }}>{">"}</span>

                  <span
                    style={{
                      color: "#1a1a1a",
                      opacity: 1,
                    }}
                  >
                    S2D QE Workflow
                  </span>
                </>
              )}
            </Box>

            <Box>
              <S2DDiagramModal />
            </Box>
          </Box>

          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 1,
              flexShrink: 0,
              zIndex: 1,
            }}
          >
            <Box>
              <StoryChip
                storyId={storyId}
                storyDesc={storyDesc}
                formatText={formatText}
              />
            </Box>

            <Box>
              <Typography
                style={{
                  color: "#7C3AED",
                  marginLeft: "auto",
                  padding: "6px",
                  borderRadius: 20,
                  cursor: "pointer",
                  background: "#fff",
                  userSelect: "none",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
                onClick={() =>
                  expandStepper === false &&
                  open === false &&
                  isCollapsed === true
                    ? expandAll()
                    : collapseAll()
                }
              >
                {expandStepper === false &&
                open === false &&
                isCollapsed === true ? (
                  <ZoomInMapOutlinedIcon
                    fontSize="small"
                    titleAccess="Expand"
                  />
                ) : (
                  <ZoomOutMapOutlinedIcon
                    fontSize="small"
                    titleAccess="Collapse"
                  />
                )}
              </Typography>
            </Box>
          </Box>
        </Box>

        {view === "landing" ? (
          <>
            <S2DSelection />
            <S2DCollapsibleTable
              goToTreeView={({
                s2d_work_items_sr_no,
                // itemId,
                // userEmail,
                itemType,
                s2d_story_sr_no,
                platform_name,
              }) => {
                dispatch(
                  setSelectedPlatformName({
                    selectedPlatformName: platform_name,
                  }),
                );
                setLoading(true);
                getItemHierarchy({
                  // itemId, userEmail,
                  s2d_work_items_sr_no,
                  itemType,
                  s2d_story_sr_no,
                })
                  .then((data) => {
                    setTreeData(data);
                    setView("tree");
                    setLoading(false);
                  })
                  .catch((error) => {
                    console.error("API error:", error);
                    setTreeData([]);
                    setView("tree");
                    setLoading(false);
                  });
              }}
            />
          </>
        ) : (
          <S2DTreeContainer treeData={treeData} storyIdValue={storyId} />
        )}
      </Box>
    </div>
  );
}
