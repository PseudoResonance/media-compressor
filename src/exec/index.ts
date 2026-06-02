import mime from "mime-types";
import childProcess from "child_process";
import osModule from "os";

type LinePredicate = (line: string) => boolean;
type LineConsumer = (line: string) => void;

interface OutputFilter {
	filter: LinePredicate;
	process: LineConsumer;
}

export default class Exec {
	private runningProcesses: childProcess.ChildProcessWithoutNullStreams[] =
		[];

	close() {
		for (const process of this.runningProcesses) {
			process.kill();
			this.runningProcesses = this.runningProcesses.filter(
				(p) => p !== process,
			);
		}
	}

	getMimeType(path: string) {
		return mime.contentType(path);
	}

	async requestAppStatus(
		app: "ffmpeg" | "ffprobe" | "mkvmerge",
	): Promise<boolean> {
		let data;
		switch (app) {
			case "ffmpeg":
				data = await this.execWithArgs("ffmpeg", ["-version"]);
				return !data.err;
			case "ffprobe":
				data = await this.execWithArgs("ffprobe", ["-version"]);
				return !data.err;
			case "mkvmerge":
				data = await this.execWithArgs("mkvmerge", ["--version"]);
				return !data.err;
		}
	}

	async runWithArgs(
		app: string,
		args: string[],
		outputFilters: OutputFilter[] = [],
	): Promise<boolean> {
		const outputFilterArr: OutputFilter[] = [];
		for (const filter of outputFilters) {
			if (
				typeof filter.filter == "function" &&
				typeof filter.process == "function"
			) {
				outputFilterArr.push(filter);
			}
		}
		return new Promise((resolve, reject) => {
			const rollingOutputBuffer: string[] = [];
			console.log(`Running ${app} ${args.join(" ")}`);
			const process = childProcess.spawn(app, args);
			if (process.pid === undefined) {
				console.error("Child process did not spawn");
				reject();
				return;
			}
			osModule.setPriority(process.pid, 10);
			process.on("error", (err) => {
				console.error(err);
				reject(err);
				this.runningProcesses = this.runningProcesses.filter(
					(p) => p !== process,
				);
			});
			process.on("exit", (code, _) => {
				if (code == 0) {
					resolve(true);
				} else {
					console.error(
						`Program terminated with code: ${code}\n${rollingOutputBuffer.join("\n")}`,
					);
					reject();
				}
				this.runningProcesses = this.runningProcesses.filter(
					(p) => p !== process,
				);
			});
			process.stderr.on("data", (data) => {
				const str = data.toString();
				// Keep rolling buffer of output strings to output errors if FFmpeg crashes
				if (rollingOutputBuffer.length >= 10)
					rollingOutputBuffer.shift();
				rollingOutputBuffer.push(str);
				for (const filter of outputFilterArr)
					if (filter.filter(str)) filter.process(str);
			});
			this.runningProcesses.push(process);
		});
	}

	async execWithArgs(
		app: string,
		args: string[],
	): Promise<{
		err?: childProcess.ExecFileException;
		stdout: string;
		stderr: string;
	}> {
		return new Promise((resolve, _) => {
			console.log(`Running ${app} ${args.join(" ")}`);
			const process = childProcess.execFile(
				app,
				args,
				(err, stdout, stderr) => {
					if (err) {
						console.error(stderr);
					}
					resolve({
						err: err ? err : undefined,
						stdout: stdout,
						stderr: stderr,
					});
					this.runningProcesses = this.runningProcesses.filter(
						(p) => p !== process,
					);
				},
			);
		});
	}
}
