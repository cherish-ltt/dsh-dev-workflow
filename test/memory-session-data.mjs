import { ArraySessionData, SessionDataService } from "@deepseek-ai/dsh-session-data";
import { checkSessionLog } from "@deepseek-ai/dsh-session";

export class MemorySessionData extends SessionDataService {
	constructor(ctx) {
		super(ctx);
		this.data = new Map();
	}

	async createData(header, options = {}) {
		const log = checkSessionLog(header.id, header, options.seed, options.inheritedEventCount, "snapshot");
		const data = new ArraySessionData(log, this);
		this.data.set(header.id, data);
		return data;
	}

	async open(id, options) {
		const data = this.data.get(id);
		if (data === undefined) throw new Error(`unknown session: ${id}`);
		return options.mode === "read" ? data.readonlyView() : data;
	}
}
