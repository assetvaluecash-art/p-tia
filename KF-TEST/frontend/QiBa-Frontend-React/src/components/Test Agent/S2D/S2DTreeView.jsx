import { useState, useEffect } from "react";
import { Box, IconButton, Tooltip } from "@mui/material";
import ChevronLeftIcon from "@mui/icons-material/ChevronLeft";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import { SimpleTreeView, TreeItem } from "@mui/x-tree-view";
import "./s2dTreeViewCss.css";
import { useSelector, useDispatch } from "react-redux";
import { setPlatformOpen } from "./s2dSlice";

export default function S2DTreeView({ data, onSelectStory }) {
  const { epic } = data;
  // const [open, setOpen] = useState(true);
  const { open } = useSelector((state) => state.s2d);
  const dispatch = useDispatch();

  useEffect(() => {
    dispatch(setPlatformOpen(true));
  }, [data]);

  const drawerWidth = "auto";
  const collapsedWidth = "2vw";

  const getSafeId = (prefix, key, index) => {
    return key && key.trim() !== "" ? key : `${prefix}-fallback-${index}`;
  };

  const getLabel = (type, key) => {
    if (key && key.trim() !== "") return formatText(key);

    if (type === "epic") return "No Parent Epic";
    if (type === "feature") return "No Parent Feature";
    if (type === "story") return "No Story ID";

    return "Unknown";
  };

  const formatText = (text) =>
    text ? text.charAt(0).toUpperCase() + text.slice(1).toLowerCase() : "";

  const EllipsisLabel = ({ children, title }) => (
    <Tooltip
      title={title ?? children}
      placement="right"
      componentsProps={{
        tooltip: {
          sx: {
            fontSize: "0.7875rem",
            lineHeight: 1.4,
          },
        },
      }}
      arrow
    >
      <span
        style={{
          display: "block",
          overflow: "hidden",
          whiteSpace: "nowrap",
          textOverflow: "ellipsis",
          maxWidth: "200px",
        }}
      >
        {children}
      </span>
    </Tooltip>
  );
  return (
    <Box
      sx={{
        width: open ? drawerWidth : collapsedWidth,
        transition: "width 0.3s",
        borderRight: open ? "1px solid #ddd" : "none",
        position: "relative",
        height: "100%",
        bgcolor: "#fff",
        display: "flex",
        flexDirection: "column",
        alignSelf: "stretch",
      }}
    >
      <IconButton
        onClick={() => dispatch(setPlatformOpen(!open))}
        sx={{
          position: "absolute",
          top: "50%",
          right: 0,
          transform: "translateY(-50%)",
          background: "#fff",
          zIndex: 10,
          "&:hover": { background: "#f5f5f5" },
        }}
      >
        {open ? <ChevronLeftIcon /> : <ChevronRightIcon />}
      </IconButton>

      {open && (
        <Box
          className="p-4 overflow-auto h-full"
          sx={{
            p: 2,
            flexGrow: 1,
            overflowY: "auto",

            scrollbarWidth: "none",
            "&::-webkit-scrollbar": {
              display: "none",
            },
          }}
        >
          <SimpleTreeView
            className="file-tree"
            sx={{
              "& .MuiTreeItem-content": {
                paddingLeft: "4px !important",
              },
              "& .MuiTreeItem-group": {
                marginLeft: "8px",
              },
            }}
            slots={{
              collapseIcon: ExpandMoreIcon,
              expandIcon: ChevronRightIcon,
            }}
          >
            <TreeItem
              itemId={getSafeId("epic", epic?.item_id, 0)}
              label={
                <EllipsisLabel title={epic?.story_summary}>
                  <strong>Epic : </strong>
                  {getLabel("epic", epic?.item_id)}
                </EllipsisLabel>
              }
            >
              {(Array.isArray(epic?.stories) ? epic.stories : []).map(
                (story, index) => (
                  <TreeItem
                    key={getSafeId("story", story?.item_id, index)}
                    itemId={getSafeId("story", story?.item_id, index)}
                    onClick={() => onSelectStory(story)}
                    label={
                      <EllipsisLabel title={story?.story_summary}>
                        <strong>Story : </strong>
                        {getLabel("story", story?.item_id)}
                      </EllipsisLabel>
                    }
                  />
                ),
              )}

              {(Array.isArray(epic?.features) ? epic.features : []).map(
                (feature, fIndex) => (
                  <TreeItem
                    key={getSafeId("feature", feature?.item_id, fIndex)}
                    itemId={getSafeId("feature", feature?.item_id, fIndex)}
                    label={
                      <EllipsisLabel title={feature?.story_summary}>
                        <strong>Feature : </strong>
                        {getLabel("feature", feature?.item_id)}
                      </EllipsisLabel>
                    }
                  >
                    {(Array.isArray(feature?.stories)
                      ? feature.stories
                      : []
                    ).map((story, sIndex) => (
                      <TreeItem
                        key={getSafeId(
                          `feature-${feature?.item_id}`,
                          story?.item_id,
                          sIndex,
                        )}
                        itemId={getSafeId(
                          `feature-${feature?.item_id}`,
                          story?.item_id || story?.key,
                          sIndex,
                        )}
                        onClick={() => onSelectStory(story)}
                        label={
                          <EllipsisLabel title={story?.story_summary}>
                            <strong>Story : </strong>
                            {getLabel("story", story?.item_id)}
                          </EllipsisLabel>
                        }
                      />
                    ))}
                  </TreeItem>
                ),
              )}
            </TreeItem>
          </SimpleTreeView>
        </Box>
      )}
    </Box>
  );
}
