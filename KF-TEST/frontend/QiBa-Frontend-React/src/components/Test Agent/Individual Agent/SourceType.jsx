import DescriptionOutlinedIcon from "@mui/icons-material/DescriptionOutlined";
import AssignmentOutlinedIcon from "@mui/icons-material/AssignmentOutlined";

const SOURCE_ICONS = {
    JIRA: AssignmentOutlinedIcon,
    Document: DescriptionOutlinedIcon,
    "User Story": AssignmentOutlinedIcon,
    "Azure DevOps": AssignmentOutlinedIcon,
};

const SourceType = ({ type = "" }) => {
    const Icon = SOURCE_ICONS[type];

    return (
        <div className="source-type">
            {Icon && (
                <Icon
                    className={`source-icon ${type
                        .toLowerCase()
                        .replace(/\s+/g, "-")}`}
                />
            )}

            {type || "--"}
        </div>
    );
};

export default SourceType;