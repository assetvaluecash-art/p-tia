import React, { useEffect, useState } from "react";
import {
  Box,
  Card,
  CardContent,
  Typography,
  IconButton,
  Menu,
  Stack,
} from "@mui/material";

import MoreHorizIcon from "@mui/icons-material/MoreHoriz";
import { useDispatch, useSelector } from "react-redux";
import { fetchDropDownValues, fetchGitRepoData } from "./qeplaybookSlice";
import personasvg from "../../assets/personasvg.svg";
import testingPhasesvg from "../../assets/testingPhasesvg.svg";
import ShowPlaybookDetail from "./Popup Modal/ShowPlaybookDetail";
import PaginationUI from "../../common/PaginationUI";
export default function EditableTagCards() {
  const [selectedCard, setSelectedCard] = useState(null);
  const [showPlaybookDetailOpen, setShowPlaybookDetailOpen] = useState(false);
  const dispatch = useDispatch();
  const {
    data: playbookData,
    searchTerm,
    filterChip,
    filterDetails,
    filterDetailsOptions,
  } = useSelector((state) => state.qeplaybook);

  const [cards, setCards] = useState(null);

  const [menuAnchorEl, setMenuAnchorEl] = useState(null);
  const [menuCardIndex, setMenuCardIndex] = useState(null);

  useEffect(() => {
    dispatch(fetchDropDownValues("TestingPhase"));
    dispatch(fetchDropDownValues("Persona"));
    dispatch(fetchGitRepoData());
  }, [dispatch]);

  useEffect(() => {
    if (Array.isArray(playbookData)) {
      setCards(playbookData);
    }
  }, [playbookData]);

  useEffect(() => {
    if (Array.isArray(playbookData) && playbookData.length > 0) {
      const filtered = playbookData.filter((prompt) => {
        const matchesSearch = prompt["Title"]
          .toLowerCase()
          .includes(searchTerm);

        const matchesPersona =
          filterChip.toLowerCase() === "all" ||
          (prompt["Persona"] &&
            prompt["Persona"].toLowerCase().includes(filterChip.toLowerCase()));

        const isEqualTestingPhase =
          (filterDetails.testingPhase.length ===
            filterDetailsOptions.testingPhaseOptions.length &&
            filterDetails.testingPhase.every((item) =>
              filterDetailsOptions.testingPhaseOptions.includes(item),
            )) ||
          filterDetails.testingPhase.length == 0;

        const matchesTestingPhase =
          isEqualTestingPhase ||
          filterDetails.testingPhase.some(
            (phase) =>
              phase.toLowerCase() === prompt["Test_Phase"].toLowerCase(),
          );

        return matchesSearch && matchesPersona && matchesTestingPhase;
      });
      setCards(filtered);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playbookData, searchTerm, filterChip, filterDetails]);

  const saveCardDetails = (data) => {
    setSelectedCard(data);
    setShowPlaybookDetailOpen(true);
  };

  const closeShowPlaybookDetail = () => {
    setSelectedCard(null);
    setShowPlaybookDetailOpen(false);
  };
  const handleMenuOpen = (event, cardIdx) => {
    setMenuAnchorEl(event.currentTarget);
    setMenuCardIndex(cardIdx);
  };

  const handleMenuClose = () => {
    setMenuAnchorEl(null);
    setMenuCardIndex(null);
  };

  return (
    <div className="card-segment p-3">
      <Box
        className="row g-4"
        sx={{
          // display: "grid",
          // gridTemplateColumns: "repeat(auto-fill,minmax(225px,0.75fr))",
          // gap: 1.5,
          // padding: "0 1.5rem 1.5rem 1.5rem",
          maxHeight: "70vh",
          overflowX: "auto",
          "&::-webkit-scrollbar": { display: "none" },
          msOverflowStyle: "none",
          scrollbarWidth: "none",
        }}
      >
        {Array.isArray(cards) && cards.length > 0 ? (
          cards.map((card, cardIdx) => {
            const {
              Playbook_ID,
              Title,
              Test_Phase,
              Persona,
              Objective,
              Applicable_Use_Cases,
              Change_Log,
              Execution_Steps,
              Expected_Outcomes,
              Notes,
              Preconditions_Required_Inputs,
              Prompt_References,
            } = card;

            return (
              <div
                className="col-sm-12 col-md-6 col-lg-4 d-flex"
                key={card.Playbook_ID || cardIdx}
              >
                <Card
                  variant="outlined"
                  sx={{
                    width: "100%",
                    height: "100%",
                    display: "flex",
                    flexDirection: "column",
                    boxShadow: "0 0 0.1875rem 0 rgba(25, 33, 61, 0.08)",
                    borderRadius: "0.475rem",
                    p: 1.5,
                    backgroundColor: "transparent",
                    "&:hover": {
                      backgroundColor: "#FAFBFF",
                      cursor: "default",
                    },
                  }}
                  onClick={() => saveCardDetails(card)}
                >
                  <CardContent
                    sx={{
                      flex: 1,
                      display: "flex",
                      flexDirection: "column",
                      p: 0,
                      "&:last-child": { pb: 0 },
                    }}
                  >
                    <Box
                      sx={{
                        display: "flex",
                        alignItems: "flex-start",
                        gap: 0.5,
                        mb: 0.75,
                      }}
                    >
                      <Typography
                        sx={{
                          flex: 1,
                          minWidth: 0,
                          fontWeight: 700,
                          fontSize: "1rem",
                          wordBreak: "break-word",
                        }}
                      >
                        {Title}
                      </Typography>
                      <IconButton
                        aria-label="more"
                        aria-controls={menuAnchorEl ? "long-menu" : undefined}
                        aria-haspopup="true"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleMenuOpen(e, cardIdx);
                        }}
                        size="small"
                        sx={{
                          flexShrink: 0,
                          mt: -0.25,
                          mr: -0.5,
                        }}
                      >
                        <MoreHorizIcon />
                      </IconButton>
                    </Box>
                    <Typography
                      variant="body2"
                      sx={{
                        fontSize: "0.9125rem",
                        lineHeight: 1.5,
                        maxHeight: "calc(0.9125rem * 1.5 * 4)",
                        overflow: "hidden",
                        display: "-webkit-box",
                        WebkitLineClamp: 4,
                        WebkitBoxOrient: "vertical",
                        textOverflow: "ellipsis",
                        whiteSpace: "normal",
                        wordBreak: "break-word",
                        position: "relative",
                        paddingRight: 0,
                        mb: 1.5,
                      }}
                    >
                      {Objective}

                      <Box
                        component="span"
                        onClick={(e) => {
                          e.stopPropagation();
                          saveCardDetails(card);
                        }}
                        sx={{
                          position: "absolute",
                          bottom: 0,
                          right: 0,
                          backgroundColor: "white",
                          color: "#1154B6",
                          fontWeight: 700,
                          fontSize: "0.9125rem",
                          cursor: "pointer",
                          pl: "0.4375rem",
                          userSelect: "none",
                        }}
                      >
                        ...see more
                      </Box>
                    </Typography>

                    <Stack
                      direction="row"
                      spacing={0.75}
                      flexWrap="wrap"
                      alignItems="center"
                      sx={{ mt: "auto" }}
                    >
                      {[Test_Phase, Persona].map((tag, index) => {
                        const icon = index === 0 ? testingPhasesvg : personasvg;

                        return (
                          <Box
                            key={index}
                            sx={{
                              display: "inline-flex",
                              alignItems: "center",
                              borderRadius: "0.725rem",
                              pr: 1.5,
                              py: 1,
                              mb: 1,
                              whiteSpace: "nowrap",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              marginLeft: "0 !important",
                            }}
                          >
                            <img
                              src={icon}
                              alt={index === 0 ? "Test Phase" : "Persona"}
                              height={14}
                              width={14}
                              style={{ marginRight: 6 }}
                            />
                            <Typography
                              variant="body2"
                              sx={{
                                fontSize: "0.7875rem",
                                userSelect: "none",
                                flexShrink: 0,
                              }}
                            >
                              {tag}
                            </Typography>
                          </Box>
                        );
                      })}
                    </Stack>
                  </CardContent>
                  <Menu
                    id="long-menu"
                    anchorEl={menuAnchorEl}
                    open={Boolean(menuAnchorEl && menuCardIndex === cardIdx)}
                    onClose={handleMenuClose}
                    PaperProps={{
                      style: {
                        maxHeight: "10.125rem",
                        width: "9.375rem",
                        padding: "0.475rem",
                      },
                    }}
                  ></Menu>
                </Card>
              </div>
            );
          })
        ) : (
          <Typography
            sx={{
              display: "flex",
              height: "70vh",
              justifyContent: "center",
              alignItems: "center",
              fontSize: "0.975rem",
              fontWeight: 600,
            }}
          >
            {cards === null ? "Loading..." : "No Results Found"}
          </Typography>
        )}

        {showPlaybookDetailOpen && (
          <ShowPlaybookDetail
            open={showPlaybookDetailOpen}
            onClose={closeShowPlaybookDetail}
            data={selectedCard}
          />
        )}
      </Box>
    </div>
  );
}
