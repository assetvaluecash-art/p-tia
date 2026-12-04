import React, { useState, useEffect, useRef } from "react";
import {
  Box,
  Card,
  CardContent,
  IconButton,
  Menu,
  MenuItem,
  Stack,
  TextField,
  Typography,
  InputAdornment,
} from "@mui/material";
import MoreHorizIcon from "@mui/icons-material/MoreHoriz";
import { useDispatch, useSelector } from "react-redux";
import {
  fetchDropDownValues,
  fetchPrompts,
  setIsDeleteModalOpen,
  createOrUpdatePromptTags,
  setIsCreateModalOpen,
} from "./promptsLibrarySlice";
import CheckIcon from "@mui/icons-material/Check";
import DeletePromptModal from "./Popup Modal/DeletePromptModal";
import prompt from "../../assets/prompt.svg";
import editPrompt from "../../assets/editPrompt.svg";
import copyIcon from "../../assets/copyMenuIcon.svg";
import deleteIcon from "../../assets/deleteMenuIcon.svg";
import editTagMenu from "../../assets/editTag.svg";
import deleteTagMenu from "../../assets/deleteTag.svg";
import { setPromptDetails } from "../Chat AI V2/chatAiSliceV2";
import { useNavigate } from "react-router-dom";
import ShowCardModal from "./Popup Modal/ShowCardModal";
import CustomPagination from "../../common/pagination";

export default function EditableTagCards({ allowWrapper, source }) {
  const [cards, setCards] = useState(null);
  const [editTag, setEditTag] = useState({ cardIndex: null, tagIndex: null });
  const [editValue, setEditValue] = useState("");
  const [menuAnchorEl, setMenuAnchorEl] = useState(null);
  const [menuCardIndex, setMenuCardIndex] = useState(null);
  const [deleteTitle, setDeleteTitle] = useState("");
  const [deleteId, setDeleteId] = useState("");
  const textRefs = useRef({});
  const [overflowMap, setOverflowMap] = useState({});
  const [showCardModalOpen, setShowCardModalOpen] = useState(false);
  const [selectedCard, setSelectedCard] = useState(null);

  // pagination
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(10);

  const paginatedCards = (cards || []).slice(
    page * rowsPerPage,
    page * rowsPerPage + rowsPerPage,
  );

  useEffect(() => {
    const updateOverflowMap = () => {
      const visible = (cards || []).slice(
        page * rowsPerPage,
        page * rowsPerPage + rowsPerPage,
      );
      const newOverflowMap = {};
      visible.forEach(({ Promptid }, idx) => {
        const key = Promptid || idx;
        const el = textRefs.current[key];
        if (!el) return;
        // With -webkit-line-clamp, scrollHeight is full content height in most browsers
        const maxH =
          parseFloat(getComputedStyle(el).maxHeight) || el.clientHeight;
        newOverflowMap[key] = el.scrollHeight > maxH + 1;
      });
      setOverflowMap((prev) => {
        const keys = Object.keys(newOverflowMap);
        const unchanged =
          keys.length === Object.keys(prev).length &&
          keys.every((k) => prev[k] === newOverflowMap[k]);
        return unchanged ? prev : newOverflowMap;
      });
    };

    const raf = requestAnimationFrame(updateOverflowMap);
    window.addEventListener("resize", updateOverflowMap);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", updateOverflowMap);
    };
  }, [cards, page, rowsPerPage]);

  const dispatch = useDispatch();
  const {
    data: promptsData,
    searchTerm,
    filterChip,
    filterDetails,
    isDeleteModalOpen,
    filterDetailsOptions,
  } = useSelector((state) => state.promptsManager);

  const navigate = useNavigate();
  useEffect(() => {
    dispatch(fetchPrompts());
    dispatch(fetchDropDownValues("TestingPhase"));
    dispatch(fetchDropDownValues("TestingType"));
    dispatch(fetchDropDownValues("Persona"));
  }, [dispatch]);

  const handleEditTag = async (payload) => {
    try {
      const resultAction = await dispatch(createOrUpdatePromptTags(payload));

      if (createOrUpdatePromptTags.fulfilled.match(resultAction)) {
        dispatch(fetchPrompts());
      } else {
        console.error("Failed to edit Tag prompt");
      }
    } catch (error) {
      console.error("Error during Tag Update", error);
    }
  };

  useEffect(() => {
    if (Array.isArray(promptsData) && promptsData.length > 0) {
      const filtered = promptsData.filter((prompt) => {
        const matchesSearch = prompt?.title?.toLowerCase().includes(searchTerm);

        const matchesPersona =
          filterChip?.toLowerCase() === "all" ||
          (filterChip?.toLowerCase() === "my prompts" &&
            prompt?.my_prompt === true) ||
          (prompt?.persona &&
            prompt?.persona?.toLowerCase().includes(filterChip?.toLowerCase()));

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
              phase?.toLowerCase() === prompt?.testingPhase?.toLowerCase(),
          );

        const isEqualTestingType =
          (filterDetails.testingType.length ===
            filterDetailsOptions.testingTypeOptions.length &&
            filterDetails.testingType.every((item) =>
              filterDetailsOptions.testingTypeOptions.includes(item),
            )) ||
          filterDetails.testingType.length == 0;

        const matchesTestingType =
          isEqualTestingType ||
          filterDetails.testingType.some(
            (type) =>
              type?.toLowerCase() === prompt?.testingType?.toLowerCase(),
          );

        return (
          matchesSearch &&
          matchesPersona &&
          matchesTestingPhase &&
          matchesTestingType
        );
      });
      setCards(filtered);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [promptsData, searchTerm, filterChip, filterDetails]);

  const handleTagClick = (cardIdx, tagIdx, tag) => {
    setEditTag({ cardIndex: cardIdx, tagIndex: tagIdx });
    setEditValue(tag);
  };

  const handleEditChange = (e) => {
    setEditValue(e.target.value);
  };

  const handleRunPrompt = (desc) => {
    handleMenuClose();
    dispatch(setPromptDetails({ startPrompt: true, promptValue: desc }));
    navigate(source);
  };

  const handleBlur = () => {
    setEditTag({ cardIndex: null, tagIndex: null });
    setEditValue("");
  };

  const saveTagEdit = (id, tags, git_prompt) => {
    const tagIndex = editTag.tagIndex;
    const tempEditValue = editValue;
    if (editValue.trim() === "") {
      setEditTag({ cardIndex: null, tagIndex: null });
      setEditValue("");
      // return;
    }

    setCards((prev) => {
      const updated = [...prev];

      const card = { ...updated[editTag.cardIndex] };
      const tagsCopy = [...card.tags];

      tagsCopy[editTag.tagIndex] = editValue.trim();

      card.tags = tagsCopy;
      updated[editTag.cardIndex] = card;

      return updated;
    });

    setEditTag({ cardIndex: null, tagIndex: null });
    setEditValue("");

    const tempTags =
      tagIndex === 0
        ? [{ title: tempEditValue }, ...(tags[1] ? [{ title: tags[1] }] : [])]
        : [{ title: tags[0] }, { title: tempEditValue }];

    const payload = { promptId: id, tags: tempTags, gitPrompt: git_prompt };

    handleEditTag(payload);
  };

  const handleEditBlur = (id, tags, git_prompt) => {
    console.log({ id, tags, git_prompt, editValue });
    // debugger
    editValue.trim() !== "" ? saveTagEdit(id, tags, git_prompt) : handleBlur();
  };

  const handleMenuOpen = (event, cardIdx) => {
    setMenuAnchorEl(event.currentTarget);
    setMenuCardIndex(cardIdx);
  };

  const handleMenuClose = () => {
    setMenuAnchorEl(null);
    setMenuCardIndex(null);
  };

  const handleDeleteCard = (Promptid, title) => {
    setDeleteId(Promptid);
    setDeleteTitle(title);
    dispatch(setIsDeleteModalOpen(true));

    handleMenuClose();
  };

  const handleEditCard = (data) => {
    handleMenuClose();
    const {
      Promptid,
      title,
      testingType,
      testingPhase,
      persona,
      desc,
      visibility,
      tags,
      status,
    } = data;
    dispatch(
      setIsCreateModalOpen({
        open: true,
        visibility: visibility,
        title: title,
        testingType: testingType,
        testingPhase: testingPhase,
        persona: persona,
        desc: desc,
        tags: tags,
        heading: "Edit Preset",
        status: status,
        promptId: Promptid,
      }),
    );
  };

  const handleCopyUpdateCard = (data) => {
    handleMenuClose();
    const {
      Promptid,
      title,
      testingType,
      testingPhase,
      persona,
      desc,
      visibility,
      tags,
      status,
    } = data;
    dispatch(
      setIsCreateModalOpen({
        open: true,
        visibility: visibility,
        title: title,
        testingType: testingType,
        testingPhase: testingPhase,
        persona: persona,
        desc: desc,
        tags: tags,
        heading: "Save To My Prompts",
        status: status,
        promptId: Promptid,
      }),
    );
  };

  const openShowCardModal = (card) => {
    setSelectedCard(card);
    setShowCardModalOpen(true);
  };

  const closeShowCardModal = () => {
    setShowCardModalOpen(false);
    setSelectedCard(null);
  };

  return (
    <Box
      className="card-segment p-3"
      sx={{
        fontSize: "0.975rem",
        fontFamily: "'DM Sans', system-ui, sans-serif !important",
        "& *": { fontFamily: "'DM Sans', system-ui, sans-serif !important" },
      }}
    >
      <Box
        className="row g-4"
        sx={{
          // display: "grid",
          // gridTemplateColumns: "repeat(3,minmax(225px,0.75fr))",
          // gap: 1.5,
          padding: "0 1.5rem 1.5rem 1.5rem",
          maxHeight: "70vh",

          overflowX: "auto",
          "&::-webkit-scrollbar": { display: "none" },
          msOverflowStyle: "none",
          scrollbarWidth: "none",
        }}
      >
        {Array.isArray(paginatedCards) && paginatedCards.length > 0 ? (
          paginatedCards.map(
            (
              {
                Promptid,
                title,
                tags,
                isNew,
                testingType,
                testingPhase,
                persona,
                desc,
                visibility,
                status,
                edit,
                my_prompt,
                git_prompt,
              },
              cardIdx,
            ) => (
              <div
                className="col-sm-12 col-md-6 col-lg-4 d-flex"
                key={Promptid || cardIdx}
              >
                <Card
                  draggable
                  onDragStart={(e) => {
                    !allowWrapper && e.dataTransfer.setData("text/plain", desc);
                  }}
                  variant="outlined"
                  sx={{
                    width: "100%",
                    height: "100%",
                    display: "flex",
                    flexDirection: "column",
                    boxShadow: my_prompt
                      ? "inset 0.1875rem 0 0 0 #C1267C"
                      : "0 0 0.1875rem 0 rgba(25, 33, 61, 0.08)",
                    borderRadius: "0.475rem",
                    p: 1.5,
                    position: "relative",
                    transition: "background-color 0.3s",
                    backgroundColor: my_prompt ? "#FFF9FC" : "transparent",
                    "&:hover": {
                      backgroundColor: my_prompt ? "#FFEAF5" : "#FAFBFF",
                      cursor: "pointer",
                    },
                  }}
                >
                  {isNew && (
                    <Box
                      sx={{
                        position: "absolute",
                        top: 0,
                        left: 0,
                        bgcolor: "#FFEB3B",
                        color: "#000",
                        px: 0.9,
                        py: 0.225,
                        borderRadius: "0.475rem",
                        fontWeight: "100",
                        fontSize: "0.7875rem",
                        userSelect: "none",
                        zIndex: 10,
                      }}
                    >
                      New
                    </Box>
                  )}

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
                        {title}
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
                        <MoreHorizIcon sx={{ fontSize: "1.225rem" }} />
                      </IconButton>
                    </Box>

                    <Typography
                      variant="body2"
                      ref={(el) => {
                        textRefs.current[Promptid || cardIdx] = el;
                      }}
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
                      {desc}

                      {overflowMap[Promptid || cardIdx] && (
                        <Box
                          component="span"
                          onClick={(e) => {
                            e.stopPropagation();
                            openShowCardModal({ title, desc, tags });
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
                      )}
                    </Typography>

                    <Stack
                      direction="row"
                      flexWrap="wrap"
                      alignItems="center"
                      sx={{
                        gap: "0.375rem",
                        mt: "auto",
                      }}
                    >
                      {[0, 1].map((tagIdx) => {
                        const isExistingTag = tagIdx < tags.length;
                        const isEditing =
                          editTag.cardIndex === cardIdx &&
                          editTag.tagIndex === tagIdx;

                        if (isExistingTag) {
                          const tag = tags[tagIdx];

                          return isEditing && !git_prompt ? (
                            <TextField
                              onBlur={handleBlur}
                              key={tagIdx}
                              size="small"
                              value={editValue}
                              onChange={handleEditChange}
                              autoFocus
                              variant="outlined"
                              inputProps={{ maxLength: 15 }}
                              sx={{
                                minWidth: "3.75rem",
                                width: "7.5vw",
                                maxWidth: "100%",
                                borderRadius: "0.475rem",
                                backgroundColor: "#EBF0FE",
                                color: "#666F8D",
                                pl: 1.125,
                                pr: 1.125,
                                py: 0.375,
                                fontSize: "0.7875rem",
                                "& .MuiOutlinedInput-root": {
                                  paddingRight: "0.5rem",
                                  "& fieldset": { borderColor: "transparent" },
                                  "&:hover fieldset": {
                                    borderColor: "transparent",
                                  },
                                  "&.Mui-focused fieldset": {
                                    borderColor: "transparent",
                                    boxShadow: "none",
                                  },
                                },
                                "& input": {
                                  padding: 0,
                                  userSelect: "text",
                                  color: "#666F8D",
                                  fontSize: "0.7875rem",
                                },
                              }}
                              InputProps={{
                                endAdornment: (
                                  <InputAdornment position="end">
                                    <IconButton
                                      size="small"
                                      onClick={() =>
                                        handleEditBlur(
                                          Promptid,
                                          tags,
                                          git_prompt,
                                        )
                                      }
                                      aria-label="save tag"
                                      edge="end"
                                      onMouseDown={(e) => e.preventDefault()}
                                    >
                                      <CheckIcon sx={{ fontSize: "1.225rem" }} />
                                    </IconButton>
                                  </InputAdornment>
                                ),
                              }}
                            />
                          ) : (
                            <Box
                              key={tagIdx}
                              sx={{
                                minWidth: "3.75rem",
                                display: "inline-flex",
                                alignItems: "center",
                                borderRadius: "0.475rem",
                                backgroundColor: "#EBF0FE",
                                pl: 1.5,
                                pr: 1.5,
                                py: 1,
                                mb: 1,
                                cursor: "pointer",
                                whiteSpace: "nowrap",
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                                "&:hover .icon-buttons": {
                                  width: "auto",
                                  opacity: 1,
                                  pointerEvents: "auto",
                                  ml: 1,
                                },
                              }}
                            >
                              <Typography
                                variant="body2"
                                sx={{
                                  fontSize: "0.7875rem",
                                  userSelect: "none",
                                  flexShrink: 0,
                                  color: "#666F8D",
                                }}
                              >
                                {tag}
                              </Typography>

                              {!git_prompt && (
                                <Box
                                  className="icon-buttons"
                                  sx={{
                                    display: "flex",
                                    gap: 0.375,
                                    width: 0,
                                    opacity: 0,
                                    pointerEvents: "none",
                                    overflow: "hidden",
                                    transition:
                                      "width 0.3s ease, opacity 0.3s ease, margin-left 0.3s ease",
                                    alignItems: "center",
                                  }}
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <img
                                    onClick={() =>
                                      handleTagClick(cardIdx, tagIdx, tag)
                                    }
                                    src={editTagMenu}
                                    alt="icon"
                                    style={{
                                      marginRight: "0.375rem",
                                      width: "1rem",
                                      height: "1rem",
                                    }}
                                  />
                                  <img
                                    src={deleteTagMenu}
                                    alt="icon"
                                    style={{
                                      marginRight: "0.375rem",
                                      width: "1rem",
                                      height: "1rem",
                                    }}
                                  />
                                </Box>
                              )}
                            </Box>
                          );
                        } else {
                          const isAdding =
                            editTag.cardIndex === cardIdx &&
                            editTag.tagIndex === tagIdx &&
                            editTag.isAdd;

                          return isAdding && !git_prompt ? (
                            <TextField
                              key={tagIdx}
                              size="small"
                              value={editValue}
                              onChange={handleEditChange}
                              onBlur={handleBlur}
                              autoFocus
                              variant="outlined"
                              placeholder="+ Add Tag"
                              inputProps={{ maxLength: 15 }}
                              sx={{
                                minWidth: "3.75rem",
                                width: "7.5vw",
                                maxWidth: "100%",
                                borderRadius: "0.475rem",
                                pl: 1.5,
                                pr: 1.5,
                                py: 0.5,
                                mb: 1,
                                fontSize: "0.7875rem",
                                backgroundColor: "#EBF0FE",
                                "& .MuiOutlinedInput-root": {
                                  paddingRight: "0.5rem",
                                  "& fieldset": { borderColor: "transparent" },
                                  "&:hover fieldset": {
                                    borderColor: "transparent",
                                  },
                                  "&.Mui-focused fieldset": {
                                    borderColor: "transparent",
                                    boxShadow: "none",
                                  },
                                },
                                "& input": {
                                  padding: 0,
                                  userSelect: "text",
                                  color: "#666F8D",
                                  fontSize: "0.7875rem",
                                },
                              }}
                              InputProps={{
                                endAdornment: (
                                  <InputAdornment position="end">
                                    <IconButton
                                      size="small"
                                      onClick={() =>
                                        handleEditBlur(
                                          Promptid,
                                          tags,
                                          git_prompt,
                                        )
                                      }
                                      aria-label="save new tag"
                                      edge="end"
                                      onMouseDown={(e) => e.preventDefault()}
                                    >
                                      <CheckIcon sx={{ fontSize: "1.225rem" }} />
                                    </IconButton>
                                  </InputAdornment>
                                ),
                              }}
                            />
                          ) : (
                            !git_prompt && (
                              <Box
                                key={tagIdx}
                                sx={{
                                  minWidth: "3.75rem",
                                  display: "inline-flex",
                                  alignItems: "center",
                                  borderRadius: "0.475rem",
                                  backgroundColor: "#EBF0FE",
                                  pl: 1.5,
                                  pr: 1.5,
                                  py: 1,
                                  mb: 1,
                                  cursor: "pointer",
                                  whiteSpace: "nowrap",
                                  overflow: "hidden",
                                  textOverflow: "ellipsis",
                                  "&:hover": { backgroundColor: "#d5d5d5" },
                                  fontSize: "0.7875rem",
                                  userSelect: "none",
                                  color: "#666F8D",
                                }}
                                onClick={() =>
                                  setEditTag({
                                    cardIndex: cardIdx,
                                    tagIndex: tagIdx,
                                    isAdd: true,
                                  })
                                }
                              >
                                + Add Tag
                              </Box>
                            )
                          );
                        }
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
                        minWidth: "11.5rem",
                        width: "auto",
                        padding: "0.475rem",
                      },
                    }}
                  >
                    <MenuItem
                      onClick={() => handleRunPrompt(desc)}
                      sx={{ fontSize: "0.975rem", gap: "0.5rem" }}
                    >
                      <img
                        src={prompt}
                        alt="icon"
                        style={{
                          width: "1.225rem",
                          height: "1.225rem",
                          flexShrink: 0,
                        }}
                      />
                      Run Preset
                    </MenuItem>
                    {my_prompt && (
                      <MenuItem
                        onClick={() =>
                          handleEditCard({
                            Promptid,
                            title,
                            testingType,
                            testingPhase,
                            persona,
                            desc,
                            visibility,
                            tags,
                            status,
                          })
                        }
                        sx={{ fontSize: "0.975rem", gap: "0.5rem" }}
                      >
                        <img
                          src={editPrompt}
                          alt="icon"
                          style={{
                            width: "1.225rem",
                            height: "1.225rem",
                            flexShrink: 0,
                          }}
                        />
                        Edit
                      </MenuItem>
                    )}
                    {!my_prompt && (
                      <MenuItem
                        onClick={() =>
                          handleCopyUpdateCard({
                            Promptid,
                            title,
                            testingType,
                            testingPhase,
                            persona,
                            desc,
                            visibility,
                            tags,
                            status,
                          })
                        }
                        sx={{ fontSize: "0.975rem", gap: "0.5rem" }}
                      >
                        <img
                          src={copyIcon}
                          alt="icon"
                          style={{
                            width: "1.225rem",
                            height: "1.225rem",
                            flexShrink: 0,
                          }}
                        />
                        Create a Copy
                      </MenuItem>
                    )}

                    {edit && (
                      <MenuItem
                        onClick={() => handleDeleteCard(Promptid, title)}
                        sx={{
                          color: "#e30000",
                          borderTop: "0.0625rem solid rgb(68,68,68,0.1)",
                          fontSize: "0.975rem",
                          gap: "0.5rem",
                        }}
                      >
                        <img
                          src={deleteIcon}
                          alt="icon"
                          style={{
                            width: "1.225rem",
                            height: "1.225rem",
                            flexShrink: 0,
                          }}
                        />
                        Delete
                      </MenuItem>
                    )}
                  </Menu>

                  <DeletePromptModal
                    open={isDeleteModalOpen}
                    onClose={() => dispatch(setIsDeleteModalOpen(false))}
                    title={deleteTitle}
                    id={deleteId}
                  ></DeletePromptModal>
                </Card>
              </div>
            ),
          )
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

        {cards?.length != 0 && (
          <CustomPagination
            count={cards?.length}
            page={page}
            rowsPerPage={rowsPerPage}
            onPageChange={(event, newPage) => setPage(newPage)}
            onRowsPerPageChange={(event) => {
              setRowsPerPage(parseInt(event.target.value, 10));
              setPage(0);
            }}
          />
        )}

        {selectedCard && (
          <ShowCardModal
            open={showCardModalOpen}
            onClose={closeShowCardModal}
            title={selectedCard.title}
            desc={selectedCard.desc}
          />
        )}
      </Box>
    </Box>
  );
}
