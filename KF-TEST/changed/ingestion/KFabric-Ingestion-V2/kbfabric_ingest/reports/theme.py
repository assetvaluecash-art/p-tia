"""Enterprise report theming (white background, black text, navy/magenta accents).

Centralizes styling so all HTML reports look consistent and client-ready.
"""

from __future__ import annotations


def enterprise_report_css() -> str:
    navy = "#0B1F3B"
    magenta = "#B0006D"
    border = "#D7DCE3"
    bg = "#FFFFFF"
    text = "#111111"
    muted = "#4B5563"
    soft = "#F7F8FA"

    return f"""
:root {{
  --navy: {navy};
  --magenta: {magenta};
  --border: {border};
  --bg: {bg};
  --text: {text};
  --muted: {muted};
  --soft: {soft};
}}

* {{
  box-sizing: border-box;
}}

body {{
  background: var(--bg);
  color: var(--text);
  font-family: Segoe UI, Arial, sans-serif;
  margin: 0;
  padding: 24px;
}}

.container {{
  max-width: 1400px;
  margin: 0 auto;
}}

h1 {{
  color: var(--navy);
  margin: 0 0 12px 0;
  padding-bottom: 10px;
  border-bottom: 4px solid var(--magenta);
}}

h2 {{
  color: var(--navy);
  margin: 24px 0 10px 0;
}}

h3 {{
  color: var(--navy);
  margin: 18px 0 8px 0;
}}

p {{
  color: var(--muted);
}}

a {{
  color: var(--magenta);
  text-decoration: none;
}}
a:hover {{
  text-decoration: underline;
}}

.section {{
  background: var(--bg);
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 16px;
  margin: 14px 0;
}}

.info-box {{
  border-left: 6px solid var(--magenta);
  background: #FAF7FB;
  padding: 12px 14px;
  border-radius: 8px;
  color: var(--muted);
  margin: 12px 0;
}}

.stats {{
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 12px;
  margin: 12px 0;
}}

.stat-card {{
  background: var(--soft);
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 12px 14px;
}}

.stat-label {{
  font-size: 12px;
  color: var(--muted);
  text-transform: uppercase;
  font-weight: 600;
}}

.stat-value {{
  font-size: 22px;
  font-weight: 700;
  color: var(--navy);
  margin-top: 4px;
}}

table {{
  width: 100%;
  border-collapse: collapse;
  margin: 10px 0;
}}

th {{
  background: var(--navy);
  color: #fff;
  font-weight: 600;
  padding: 10px;
  text-align: left;
}}

td {{
  border-bottom: 1px solid var(--border);
  padding: 10px;
  vertical-align: top;
  color: var(--text);
}}

tr:hover td {{
  background: #FCFCFD;
}}

pre {{
  background: #0B1020;
  color: #E6E6FF;
  padding: 10px;
  border-radius: 8px;
  overflow: auto;
}}

.badge {{
  display: inline-block;
  padding: 2px 8px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--soft);
  color: var(--navy);
  font-size: 12px;
  font-weight: 600;
}}

.bar-row {{
  display: flex;
  gap: 10px;
  align-items: center;
  margin: 6px 0;
}}
.bar-label {{
  width: 260px;
  color: var(--text);
}}
.bar-track {{
  flex: 1;
  background: #EEF2FF;
  border: 1px solid var(--border);
  border-radius: 8px;
  height: 14px;
  overflow: hidden;
}}
.bar-fill {{
  height: 14px;
  background: var(--navy);
}}
.bar-value {{
  width: 80px;
  text-align: right;
  color: var(--muted);
}}

.pii-flag {{
  padding: 3px 8px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 700;
  border: 1px solid var(--border);
}}
.pii-yes {{
  background: #FDECEC;
  color: #B0006D;
}}
.pii-no {{
  background: #E8F5E9;
  color: #0B1F3B;
}}
"""


