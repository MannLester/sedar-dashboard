type Answer = { condition: string; findings?: string };
/** The first task that still blocks signing: no answer yet, or a problem nobody described. */
export const nextToAnswer = <T extends Answer>(tasks: T[]): T | undefined => tasks.find((task) => task.condition === "pending" || task.condition === "issue" && !task.findings?.trim());
