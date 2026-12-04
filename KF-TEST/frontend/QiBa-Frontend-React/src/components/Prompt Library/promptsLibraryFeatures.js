


function formatDate(date) {
  const day = date.getDate();
  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const month = monthNames[date.getMonth()];
  const year = date.getFullYear();
  return `${day} ${month} ${year}`;
}

function isSameDay(d1, d2) {
  return (
    d1.getDate() === d2.getDate() &&
    d1.getMonth() === d2.getMonth() &&
    d1.getFullYear() === d2.getFullYear()
  );
}


function getDateLabel(dateStr) {
  const date = new Date(dateStr);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);

  if (isSameDay(date, today)) {
    return `Today ${formatDate(date)}`;
  } else if (isSameDay(date, yesterday)) {
    return `Yesterday ${formatDate(date)}`;
  } else {
    return formatDate(date);
  }
}

// export default function groupPromptsByDate(prompts) {
//   const grouped = prompts.reduce((acc, prompt) => {
//     const label = getDateLabel(prompt.createdon);

//     if (!acc[label]) {
//       acc[label] = [];
//     }

//     acc[label].push({ chat_name: prompt.title });
//     return acc;
//   }, {});

//   const data = Object.entries(grouped).map(([date, items]) => ({
//     date,
//     items,
//   }));

//   return {
//     title: 'My recent prompts',
//     data,
//   };
// }

export default function groupPromptsByDate(prompts) {
  const grouped = (prompts || []).reduce((acc, prompt) => {
    const dateStr = prompt.createdon;
    if (!dateStr) {
      return acc;
    }

    const date = new Date(dateStr);
    const label = getDateLabel(dateStr);

    if (!acc[label]) {
      acc[label] = { date, items: [] };
    }


    acc[label].items.push({ chat_name: prompt.title, desc: prompt.desc });
    return acc;
  }, {});

  const sortedEntries = Object.entries(grouped).sort((a, b) => b[1].date - a[1].date);

  const data = sortedEntries.map(([label, group]) => ({
    date: label,
    items: group.items,
  }));



  return {
    title: 'My recent presets',
    data,
  };
}


export const isNewData = (prompts) => {

  const today = new Date();

  const updatedArray = prompts.map(item => {
    const createdDate = new Date(item.createdon);

    const diffTime = today - createdDate;

    const diffDays = diffTime / (1000 * 60 * 60 * 24);


    return {
      ...item,
      isNew: diffDays <= 1 && diffDays >= 0,
    };
  });

  return updatedArray;

}


export const convertResponse = (input) => {
  return {
    showValidate: true,
    context: input?.care?.clarity?.suggestions ?? '',
    action: input?.care?.accountability?.suggestions ?? '',
    result: input?.care?.robustness?.suggestions ?? '',
    example: input?.care?.ethics?.suggestions ?? '',

    contextRes: input?.care?.clarity?.band ?? '',
    actionRes: input?.care?.accountability?.band ?? '',
    resultRes: input?.care?.robustness?.band ?? '',
    exampleRes: input?.care?.ethics?.band ?? '',

    contextNum: input?.care?.clarity?.score ?? 0,
    actionNum: input?.care?.accountability?.score ?? 0,
    resultNum: input?.care?.robustness?.score ?? 0,
    exampleNum: input?.care?.ethics?.score ?? 0,

    overallNum: input?.overall_score ?? 0


  };
}

