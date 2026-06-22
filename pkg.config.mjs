const targetEnv = "BUILD_PKG_TARGET";

const getTargets = () => {
	// eslint-disable-next-line no-undef
	if (!(targetEnv in process.env)) {
		throw new Error(`Target not configured in ENV [${targetEnv}]`);
	}
	// eslint-disable-next-line no-undef
	const targetBase = process.env[targetEnv];
	const targetSplit = targetBase.split("-");
	if (targetSplit.length != 3) {
		throw new Error(`Invalid target in ENV [${targetEnv}]=[${targetBase}]`);
	}
	switch (targetSplit[1]) {
		case "linux":
		case "alpine":
		case "win":
		case "macos":
			return [targetBase];
		default:
			throw new Error(
				`Unknown target in ENV [${targetEnv}]=[${targetBase}]`,
			);
	}
};

const getAssets = () => {
	// eslint-disable-next-line no-undef
	if (!(targetEnv in process.env)) {
		throw new Error(`Target not configured in ENV [${targetEnv}]`);
	}
	// eslint-disable-next-line no-undef
	const targetBase = process.env[targetEnv];
	const targetSplit = targetBase.split("-");
	if (targetSplit.length != 3) {
		throw new Error(`Invalid target in ENV [${targetEnv}]=[${targetBase}]`);
	}
	switch (targetSplit[1]) {
		case "linux":
			return [
				`node_modules/@img/sharp-wasm32/**/*`,
				`node_modules/@emnapi/runtime/**/*`,
				// `node_modules/@img/sharp-linux-${targetSplit[2]}/**/*`,
				// `node_modules/@img/sharp-libvips-linux-${targetSplit[2]}/**/*`,
			];
		case "alpine":
			return [
				`node_modules/@img/sharp-linuxmusl-${targetSplit[2]}/**/*`,
				`node_modules/@img/sharp-libvips-linuxmusl-${targetSplit[2]}/**/*`,
			];
		case "win":
			return [
				`node_modules/@img/sharp-win32-${targetSplit[2]}/**/*`,
				`node_modules/@img/sharp-libvips-win32-${targetSplit[2]}/**/*`,
			];
		case "macos":
			return [
				`node_modules/@img/sharp-darwin-${targetSplit[2]}/**/*`,
				`node_modules/@img/sharp-libvips-darwin-${targetSplit[2]}/**/*`,
			];
		default:
			throw new Error(
				`Unknown target in ENV [${targetEnv}]=[${targetBase}]`,
			);
	}
};

export default {
	targets: getTargets(),
	assets: getAssets(),
	outputPath: "./build/dist",
	// sea: true,
};
