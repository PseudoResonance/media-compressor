import path from "node:path";
import type I18n from "../i18n";
import { type Job } from "../job";
import {
	jobLoggerError,
	jobLoggerInfo,
	JobType,
	type JobOptions,
} from "../job";
import compressAudio from "./audio";
import compressImage from "./image";
import compressVideo from "./video";
import os from "node:os";
import fs from "node:fs";
import type Exec from "../exec";
import { v4 as uuidv4 } from "uuid";

export default async function compressFileType(
	i18n: I18n,
	exec: Exec,
	job: Job,
	globalOptions?: JobOptions,
): Promise<string> {
	for (const [category, categoryValues] of Object.entries(job.options)) {
		for (const [setting, value] of Object.entries(categoryValues!)) {
			// Output all selected options to logs
			jobLoggerInfo(job, `Option: ${category}.${setting} = ${value}`);
		}
	}
	try {
		job.workingPaths.tmpDir = await setupTmpDir(
			uuidv4().replaceAll("-", ""),
		);
	} catch (error) {
		jobLoggerError(job, error);
		throw new Error("Unable to finish compression!", { cause: error });
	}
	job.startCompressionTime = new Date();
	jobLoggerInfo(
		job,
		`Start time: ${job.startCompressionTime.toLocaleString()}`,
	);
	switch (job.type) {
		case JobType.IMAGE:
			return await handleProcessing(
				i18n,
				job,
				compressImage(i18n, exec, job, globalOptions),
				globalOptions,
			);
			break;
		case JobType.VIDEO:
			return await handleProcessing(
				i18n,
				job,
				compressVideo(i18n, exec, job, globalOptions),
				globalOptions,
			);
			break;
		case JobType.AUDIO:
			return await handleProcessing(
				i18n,
				job,
				compressAudio(i18n, exec, job, globalOptions),
				globalOptions,
			);
			break;
	}
}

async function handleProcessing(
	i18n: I18n,
	job: Job,
	promise: Promise<string>,
	globalOptions?: JobOptions,
): Promise<string> {
	try {
		const returnedFile = await promise;

		job.endCompressionTime = new Date();
		jobLoggerInfo(
			job,
			`End time: ${job.endCompressionTime.toLocaleString()}`,
		);
		let compressionTimeDiff =
			(job.endCompressionTime.getTime() -
				(job.startCompressionTime as Date).getTime()) /
			1000;
		const compressionTimeSeconds = compressionTimeDiff % 60;
		compressionTimeDiff =
			(compressionTimeDiff - compressionTimeSeconds) / 60;
		const compressionTimeMinutes = compressionTimeDiff % 60;
		const compressionTimeHours =
			(compressionTimeDiff - compressionTimeMinutes) / 60;
		jobLoggerInfo(
			job,
			`Time to compress: ${compressionTimeHours.toFixed(0)}:${compressionTimeMinutes.toFixed(0).padStart(2, "0")}:${compressionTimeSeconds.toFixed(3).padStart(6, "0")}`,
		);
		if (!globalOptions?.keepTemporaryFiles) {
			try {
				fs.rmSync(job.workingPaths.tmpDir, { recursive: true });
			} catch (_) {
				/* empty */
			}
		}
		return returnedFile;
	} catch (error) {
		job.endCompressionTime = new Date();
		jobLoggerInfo(
			job,
			`End time: ${job.endCompressionTime.toLocaleString()}`,
		);
		let compressionTimeDiff =
			(job.endCompressionTime.getTime() -
				(job.startCompressionTime as Date).getTime()) /
			1000;
		const compressionTimeSeconds = compressionTimeDiff % 60;
		compressionTimeDiff =
			(compressionTimeDiff - compressionTimeSeconds) / 60;
		const compressionTimeMinutes = compressionTimeDiff % 60;
		const compressionTimeHours =
			(compressionTimeDiff - compressionTimeMinutes) / 60;
		jobLoggerInfo(
			job,
			`Time to error: ${compressionTimeHours.toFixed(0)}:${compressionTimeMinutes.toFixed(0).padStart(2, "0")}:${compressionTimeSeconds.toFixed(3).padStart(6, "0")}`,
		);
		jobLoggerError(job, error);
		if (!globalOptions?.keepTemporaryFiles) {
			try {
				fs.rmSync(job.workingPaths.tmpDir, { recursive: true });
			} catch (_) {
				/* empty */
			}
		}

		const errorReportPath = path.join(
			job.fileOutput.path,
			`${job.file.parsed.base}.error.json`,
		);
		fs.writeFileSync(
			errorReportPath,
			JSON.stringify(
				{
					logs: job.logs,
					...(job.probeData ? { probeData: job.probeData } : {}),
					...(job.probeDataFinal
						? { probeDataFinal: job.probeDataFinal }
						: {}),
				},
				undefined,
				2,
			),
			{ encoding: "utf-8" },
		);
		console.log(i18n.format("FILE_WRITTEN_TO", errorReportPath));
		throw new Error("Unable to finish compression!", { cause: error });
	}
}

async function setupTmpDir(subPath: string) {
	try {
		const tmpDir = path.join(os.tmpdir(), `filecompressor/${subPath}`);
		fs.mkdirSync(tmpDir, {
			recursive: true,
		});
		if (fs.existsSync(tmpDir)) {
			try {
				fs.accessSync(tmpDir, fs.constants.R_OK | fs.constants.W_OK);
				return tmpDir;
			} catch (error) {
				throw new Error(
					`Missing read/write access to temporary directory`,
					{ cause: error },
				);
			}
		}
		throw new Error(`Missing temporary directory`);
	} catch (error) {
		throw new Error(`Unable to setup temporary directory`, {
			cause: error,
		});
	}
}
