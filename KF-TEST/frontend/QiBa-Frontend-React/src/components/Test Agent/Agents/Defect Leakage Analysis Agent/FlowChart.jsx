import React from "react";
import ReactFlow, { Background, Controls } from "reactflow";
import "reactflow/dist/style.css";
import StepEdge from './StepEdge';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';

export default function FlowChart({ nodeData = [] }) {
    console.log("here", { nodeData })

    const getBorderColor = (status) => {
        const normalizedStatus = status.toLowerCase() || '';
        if (normalizedStatus === "completed") return "green";
        if (normalizedStatus === "running") return "rgb(255, 191, 0)";
        if (normalizedStatus === "pending") return "#595959";
        if (normalizedStatus === "failed") return "red";
        return "rgba(255, 255, 255, 1)";
    };

    const generateNodes = (
        data,
        startX = 100,
        startY = 50,
        spacingX = 250,
        spacingY = 150,
        itemsPerRow = 3
    ) => {
        let failureEncountered = false;

        return data.map((item, index) => {

            if (item.description.toLowerCase() === "failed") {
                failureEncountered = true;
            }

            const row = Math.floor(index / itemsPerRow);
            const col =
                index % 2 === 0
                    ? index % itemsPerRow
                    : Math.abs((index % itemsPerRow) - (itemsPerRow - 1));

            return {
                id: item.id,
                position: {
                    x: startX + col * spacingX,
                    y: startY + row * spacingY,
                },
                data: {
                    label: (
                        <NodeContent
                            title={item.title}
                            description={item.description}
                        />
                    ),
                },
                style: {
                    padding: 16,
                    borderRadius: 12,
                    border: `1.5px solid ${getBorderColor(item.description)}`,
                    boxShadow: "0px 2px 8px 0px rgba(154, 174, 209, 0.27)",
                    width: 200,
                    gap: "10px",
                    background: failureEncountered
                        ? "#e6e6e6"
                        : "linear-gradient(to top, rgba(238, 243, 253, 1), rgba(249, 243, 251, 1))",
                },
            };
        });
    };


    //accordian - do not remove
    // function NodeContent({ title, description }) {
    //     const [expanded, setExpanded] = React.useState(false);

    //     return (
    //         <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
    //             <strong>{title}</strong>


    //             {expanded && (
    //                 <div style={{
    //                     fontSize: '12px',
    //                     color: '#444',
    //                     marginTop: '6px',
    //                     whiteSpace: 'pre-wrap',
    //                     wordWrap: 'break-word',
    //                     overflowWrap: 'break-word',
    //                     textAlign: 'center',
    //                 }}>
    //                     {description}
    //                 </div>
    //             )
    //             }

    //             <div onClick={() => setExpanded(!expanded)} style={{ cursor: 'pointer', marginTop: '6px' }}>
    //                 <ExpandMoreIcon
    //                     style={{
    //                         transform: expanded ? 'rotate(180deg)' : 'rotate(0deg)',
    //                         transition: 'transform 0.2s',
    //                     }}
    //                 />
    //             </div>
    //         </div >
    //     );
    // }


    // no accordian
    function NodeContent({ title, description }) {
        return (
            <div style={{
                textAlign: 'center',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center'
            }}>
                <strong>{title}</strong>

                <div
                    style={{
                        fontSize: '12px',
                        color: '#444',
                        marginTop: '6px',
                        whiteSpace: 'pre-wrap',
                        wordWrap: 'break-word',
                        overflowWrap: 'break-word',
                        textAlign: 'center',
                    }}
                >
                    {description?.charAt(0).toUpperCase() + description?.slice(1).toLowerCase()}

                </div>
            </div>
        );
    }





    const nodes = generateNodes(nodeData);

    const generateEdges = (data) => {
        return data.map((item, index) => {
            if (index === data.length - 1) return null;
            return {
                id: `e${item.id}-${data[index + 1].id}`,
                source: item.id,
                target: data[index + 1].id,
                type: "step",


            };
        }).filter(Boolean);
    };

    const edges = generateEdges(nodeData);
    console.log(edges)

    const edgeTypes = {
        step: StepEdge,
    };

    return (
        <div style={{ width: "75%", height: "400px" }}>
            <ReactFlow nodes={nodes} edges={edges} edgeTypes={edgeTypes}>
                <Background color="#aaa" gap={16} />
                <Controls showZoom={false} showInteractive={false} />
            </ReactFlow>
        </div>
    );
}
