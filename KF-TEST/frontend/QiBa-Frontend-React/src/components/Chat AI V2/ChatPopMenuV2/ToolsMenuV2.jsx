import React, { useState, useRef, useEffect } from "react";
import Draggable from "react-draggable";
import { Menu, Popover, Paper } from "@mui/material";
import "bootstrap/dist/css/bootstrap.min.css";
import PromptLibrary from "../../Prompt Library/PromptLibrary";
import editTool from "../../../assets/toolsMenu/editTool.svg";
import promptTool from "../../../assets/toolsMenu/promptTool.svg";
import qeTool from "../../../assets/toolsMenu/qeTool.svg";
import testAgentTool from "../../../assets/toolsMenu/testAgentTool.svg";

const ToolsMenuV2 = ({ tools, closeModal, source = "" }) => {
  const [anchorEl, setAnchorEl] = useState(null);
  const openMenu = Boolean(anchorEl);

  const [openPopover, setOpenPopover] = useState(false);

  const paperRef = useRef(null);

  const handleClick = (event) => {
    setAnchorEl(event.currentTarget);
  };

  const handleCloseMenu = () => {
    setAnchorEl(null);
  };

  const handleOpenPromptLibrary = () => {
    handleCloseMenu();

    setOpenPopover(true);
  };

  const handleClosePopover = () => {
    setOpenPopover(false);
  };

  useEffect(() => {
    if (closeModal) {
      handleClosePopover();
    }
  }, [closeModal]);

  const menuOptions = [
    // { label: 'Pulse Chat', icon: editTool, onClick: handleCloseMenu },
    // { label: 'Agents', icon: testAgentTool, onClick: handleCloseMenu },
    { label: "Presets", icon: promptTool, onClick: handleOpenPromptLibrary },

    // { label: 'Knowledge & Training', icon: ktTool, onClick: handleCloseMenu },
    // { label: 'Playbook', icon: qeTool, onClick: handleCloseMenu },
  ];

  return (
    <>
      <div
        className="d-flex align-items-center cursor-pointer"
        onClick={handleClick}
      >
        <img src={tools} alt="Tools" className="toolsIcon me-2" />
        <span>Tools</span>
      </div>

      <Menu
        anchorEl={anchorEl}
        open={openMenu}
        onClose={handleCloseMenu}
        MenuListProps={{
          "aria-labelledby": "tools-button",
        }}
        anchorOrigin={{ vertical: "top", horizontal: "left" }}
        transformOrigin={{ vertical: "bottom", horizontal: "left" }}
        PaperProps={{
          style: {
            maxWidth: "20rem",
            padding: "10px",
            boxShadow: "0px 0px 6px 0px rgba(0, 0, 0, 0.13)",
          },
        }}
      >
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(1, 1fr)",
            gap: "8px",
          }}
        >
          {menuOptions.map((option, index) => (
            <div
              key={index}
              className="d-flex flex-column align-items-center text-center"
              style={{
                overflow: "hidden",
                wordBreak: "break-word",
                fontSize: "10px",
                cursor: "pointer",
              }}
              onClick={option.onClick}
            >
              <div style={{ fontSize: "16px" }}>
                <img src={option.icon} height={24} width={24} alt={option} />
              </div>
              <div style={{ marginTop: "4px" }}>{option.label}</div>
            </div>
          ))}
        </div>
      </Menu>

      {openPopover && (
        <Draggable
          handle=".draggable-handle"
          nodeRef={paperRef}
          cancel={'[class*="MuiDialogContent-root"]'}
        >
          <Paper
            ref={paperRef}
            style={{
              position: "fixed",
              top: 10,
              left: 100,
              width: "85vw",
              height: 500,
              zIndex: 999,
              boxShadow: "0 0 10px rgba(0,0,0,0.3)",
              padding: "10px",
              backgroundColor: "white",
              borderRadius: "4px",
              userSelect: "none",
            }}
          >
            <div
              className="draggable-handle"
              style={{
                cursor: "move",
                padding: "8px",
                fontWeight: "bold",
                borderBottom: "1px solid #ccc",
                marginBottom: "8px",
              }}
            >
              Presets
              <button
                onClick={handleClosePopover}
                style={{
                  float: "right",
                  cursor: "pointer",
                  background: "none",
                  border: "none",
                }}
                aria-label="Close"
              >
                ✖
              </button>
            </div>
            <div
              className="draggable-handle"
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                width: "10px",
                height: "100%",
                cursor: "move",
                zIndex: 1500,
                backgroundColor: "transparent",
              }}
            />

            <div
              className="draggable-handle"
              style={{
                position: "absolute",
                top: 0,
                right: 0,
                width: "10px",
                height: "100%",
                cursor: "move",
                zIndex: 1500,
                backgroundColor: "transparent",
              }}
            />
            <div style={{ height: "calc(100% - 40px)", overflowY: "auto" }}>
              <PromptLibrary allowWrapper={false} source={source} />
            </div>

            <div
              className="draggable-handle"
              style={{
                cursor: "move",
                fontWeight: "bold",
                marginBottom: "10px",
                minHeight: "15px",
              }}
            ></div>
          </Paper>
        </Draggable>
      )}
    </>
  );
};

export default ToolsMenuV2;
