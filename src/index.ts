import I18n from "./i18n";
import process from "node:process";
import yargs from "yargs";
import { hideBin } from "yargs/helpers";
import Options from "./options";
import Exec from "./exec";
import { createJob } from "./job";
import compressFileType from "./compressor";
import path from "node:path";

async function main() {
	const i18n = new I18n(yargs().locale());
	const exec = new Exec();
	const argv = yargs(hideBin(process.argv))
		.option("verbose", {
			alias: "v",
			type: "boolean",
			describe: i18n.format("FLAG_DESCRIPTION_VERBOSE"),
			default: false,
		})
		.command(
			`* <${i18n.format("FLAG_NAME_FILE")}> <${i18n.format("FLAG_NAME_FILE_OUTPUT")}>`,
			"",
			(yargs) => {
				yargs
					.positional(i18n.format("FLAG_NAME_FILE"), {
						describe: i18n.format("FLAG_DESCRIPTION_FILE"),
					})
					.positional(i18n.format("FLAG_NAME_FILE_OUTPUT"), {
						describe: i18n.format("FLAG_DESCRIPTION_FILE_OUTPUT"),
					});
			},
		)
		.help()
		.parseSync();
	const options = new Options(i18n, exec);
	try {
		const job = createJob({
			file: {
				path: path.resolve(
					argv[i18n.format("FLAG_NAME_FILE")] as string,
				),
			},
			fileOutput: {
				path: path.resolve(
					argv[i18n.format("FLAG_NAME_FILE_OUTPUT")] as string,
				),
			},
		});
		await options.prompt(job);
		const file = await compressFileType(i18n, exec, job, {
			keepTemporaryFiles: false,
			useReplaygain: false,
		});
		console.log(i18n.format("FILE_WRITTEN_TO", file));
	} catch (err) {
		console.error(err);
		exec.close();
		process.exit(1);
	}
	exec.close();
	process.exit(0);
}

main();
