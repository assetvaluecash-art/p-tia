
export const LABEL_PRIORITY = {
  ProductLine: 1,
  Function: 2,
  SubFunction: 3,
};

export const sortByLabelPriority = (arr = []) => {
  return [...arr].sort((a, b) => {
    const pa = LABEL_PRIORITY[a.label] || 99;
    const pb = LABEL_PRIORITY[b.label] || 99;

    if (pa !== pb) return pa - pb;

    // fallback → higher count first
    return (b.domain_label_count || 0) - (a.domain_label_count || 0);
  });
};