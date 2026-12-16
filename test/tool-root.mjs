export function installToolRoot(root) {
	const included = [];
	const registry = {
		register() {
			throw new Error("test tool root does not support direct registration");
		},
		include(source) {
			included.push(source);
			return () => {
				const index = included.indexOf(source);
				if (index >= 0) included.splice(index, 1);
			};
		},
		get(name, scope) {
			for (let index = included.length - 1; index >= 0; index -= 1) {
				const tool = included[index].get(name, scope);
				if (tool !== undefined) return tool;
			}
			return undefined;
		},
		getAll(scope) {
			return included.flatMap((source) => [...source.getAll(scope)]);
		},
	};
	return root.tools.setRoot(registry);
}
