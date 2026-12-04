const StatCard = ({ title, value, subtitle, icon, color, iconBg }) => (
  <div className="stats-card">
    <div className="stats-card-top">
      <span className="stats-title">{title}</span>
      <span
        className="stats-icon"
        style={{ color, background: iconBg || "#eaf4fa" }}
      >
        {icon}
      </span>
    </div>

    <div className="stats-value">{value}</div>
    <div className="stats-subtitle" style={color ? { color } : undefined}>
      {subtitle}
    </div>
  </div>
);

export default StatCard;
