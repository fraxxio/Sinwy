export const planPath = (issue: number) => `docs/issue-${issue}-plan.md`;

export type PlanPhase = {
	number: number;
	title: string;
	status: string;
};

const cells = (line: string) =>
	line
		.trim()
		.replace(/^\||\|$/g, "")
		.split("|")
		.map((cell) => cell.trim());

const phases = (planMarkdown: string): PlanPhase[] => {
	const lines = planMarkdown.split("\n");
	const start = lines.findIndex((line) => /^##\s+Status\s*$/.test(line));
	if (start === -1) throw new Error("the plan has no ## Status section");

	const rows: PlanPhase[] = [];
	for (const line of lines.slice(start + 1)) {
		if (/^#{1,2}\s/.test(line)) break;
		if (!line.trim().startsWith("|")) continue;
		const [number, title = "", , status = ""] = cells(line);
		if (!number || !/^\d+$/.test(number)) continue;
		rows.push({ number: Number(number), title, status });
	}
	if (rows.length === 0) throw new Error("the plan's Status table is empty");
	return rows;
};

export const remainingPhases = (planMarkdown: string) =>
	phases(planMarkdown).filter((phase) => phase.status === "todo");

export type BuildStep = "plan" | "phase" | "ship";

// An unreadable Status table still goes to a phase step: the phase skill reads
// the plan itself and reports failed if it can't.
export const buildStep = (planMarkdown: string | undefined): BuildStep => {
	if (planMarkdown === undefined) return "plan";
	try {
		return remainingPhases(planMarkdown).length > 0 ? "phase" : "ship";
	} catch {
		return "phase";
	}
};
