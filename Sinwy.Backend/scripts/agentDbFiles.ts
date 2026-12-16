type PassTarget = { host: string; port: number };

export const withoutSections = (content: string, names: string[]) => {
	let skipping = false;
	return content
		.split("\n")
		.filter((line) => {
			const header = line.match(/^\s*\[(.+)\]\s*$/);
			if (header?.[1] !== undefined) {
				skipping = names.includes(header[1]);
			}
			return !skipping;
		})
		.join("\n")
		.trim();
};

// drops the users' lines for every database on this server, so the "*" line replaces per-database ones
export const withoutPassEntries = (
	content: string,
	{ host, port }: PassTarget,
	users: string[],
) =>
	content
		.split("\n")
		.filter((line) => {
			const [lineHost, linePort, , user] = line.split(":");
			return !(
				lineHost === host &&
				linePort === String(port) &&
				user !== undefined &&
				users.includes(user)
			);
		})
		.join("\n")
		.trim();

export const passEntry = (
	{ host, port }: PassTarget,
	user: string,
	password: string,
) => `${host}:${port}:*:${user}:${password}`;

export const joinBlocks = (separator: string, blocks: string[]) =>
	`${blocks.filter(Boolean).join(separator)}\n`;
