import {
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
} from "recharts";
import { severities, type RecordRow } from "./data";
const colors = ["#ff526d", "#ff9462", "#f7c860", "#38bdf8", "#92a5bb"];
export default function Chart({ list }: { list: RecordRow[] }) {
  const values = severities.map((name) => ({
    name,
    count: list.filter((f) => f.severity === name).length,
  }));
  return (
    <article className="panel stack">
      <h2>Active findings by severity</h2>
      <div style={{ height: 200 }} aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={values}>
            <XAxis dataKey="name" fontSize={12} stroke="var(--muted)" />
            <YAxis allowDecimals={false} width={36} stroke="var(--muted)" />
            <Tooltip
              cursor={false}
              contentStyle={{ background: "var(--surface)" }}
            />
            <Bar
              isAnimationActive={false}
              dataKey="count"
              radius={[5, 5, 0, 0]}
            >
              {values.map((v, i) => (
                <Cell key={v.name} fill={colors[i]} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="flex flex-wrap gap-4">
        {values.map((v) => (
          <a className="link" key={v.name} href={"#findings/" + v.name}>
            {v.name} ({v.count})
          </a>
        ))}
      </div>
    </article>
  );
}
