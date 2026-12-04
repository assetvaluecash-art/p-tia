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


// export default function groupPlayBookByDate(prompts) {
//     const grouped = prompts.reduce((acc, prompt) => {
//         const dateStr = prompt.CreatedOn;
//         if (!dateStr) {
//             return acc;
//         }

//         const label = getDateLabel(dateStr);

//         if (!acc[label]) {
//             acc[label] = [];
//         }

//         acc[label].push({ chat_name: prompt.Title });

//         return acc;
//     }, {});

//     const data = Object.entries(grouped).map(([date, items]) => ({
//         date,
//         items,
//     }));

//     return {
//         title: 'Recent QE Playbook',
//         data,
//     };
// }

export default function groupTestAgentByDate(agents) {
    const grouped = (agents || []).reduce((acc, agent) => {
        const dateStr = agent.createdon;
        if (!dateStr) {
            return acc;
        }

        const date = new Date(dateStr);
        const label = getDateLabel(dateStr);

        if (!acc[label]) {
            acc[label] = { date, items: [] };
        }

        acc[label].items.push({ chat_name: agent.title });

        return acc;
    }, {});

    const sortedEntries = Object.entries(grouped).sort((a, b) => b[1].date - a[1].date);


    const data = sortedEntries.map(([label, group]) => ({
        date: label,
        items: group.items,
    }));

    return {
        title: 'Recent Agents',
        data,
    };
}


export const extractUniqueSubFunctionNames = (response) => {
    if (!response?.impact_path?.triplets) return [];

    const namesSet = new Set();

    response.impact_path.triplets.forEach((triplet) => {
        const aName = triplet?.a?.properties?.name;
        const bName = triplet?.b?.properties?.name;

        if (aName) namesSet.add(aName);
        if (bName) namesSet.add(bName);
    });

    return Array.from(namesSet);
};