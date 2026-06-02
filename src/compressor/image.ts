import type Exec from "../exec";
import I18n from "../i18n";
import type { JobOptions } from "../job";
import { jobLoggerInfo, JobType, type Job } from "../job";
import path from "node:path";
import sharp from "sharp";
import fs from "node:fs";

interface CompressionState {
	i: number;
	quality: number;
	width: number;
	height: number;
}

export async function getMetadata(path: string): Promise<sharp.Metadata> {
	const input = fs.createReadStream(path);
	const metadata = await input.pipe(sharp()).metadata();
	input.close();
	return metadata;
}

// Main function to compress a given image
export default async function compressImage(
	_i18n: I18n,
	_exec: Exec,
	job: Job,
	globalOptions?: JobOptions,
): Promise<string> {
	if (job.type !== JobType.IMAGE) {
		throw new Error(
			`Unprocessable job type ${job.type} for image compressor`,
		);
	}
	if (!job.imageMetadata) {
		throw new Error("Cannot read image metadata");
	}
	job.workingPaths.tmpImagePath = path.join(job.workingPaths.tmpDir, "image");
	fs.mkdirSync(job.fileOutput.path, { recursive: true });
	job.workingPaths.compressedPath = path.join(
		job.fileOutput.path,
		`${job.file.parsed.base}.compressed.webp`,
	);

	const originalFileStats = fs.statSync(job.file.path);
	const originalFileSize = originalFileStats ? originalFileStats.size : 0;
	jobLoggerInfo(job, `Original file size: ${originalFileSize} bytes`);

	const compressionState: CompressionState = {
		i: 0,
		quality: 100,
		width: 0,
		height: 0,
	};
	for (
		;
		compressionState.i < job.options.basic.maxIterations;
		compressionState.i++
	) {
		compressionState.quality =
			100 - compressionState.i * job.options.basic.qualityStep;
		if (
			compressionState.i > 0 &&
			job.imageMetadata.width * job.imageMetadata.height >
				job.options.basic.minPixels
		) {
			const sizeMultiplier = Math.sqrt(
				job.options.basic.minPixels /
					(job.imageMetadata.width * job.imageMetadata.height),
			);
			compressionState.width = Math.floor(
				job.imageMetadata.width * sizeMultiplier,
			);
			compressionState.height = Math.floor(
				job.imageMetadata.height * sizeMultiplier,
			);
		} else {
			compressionState.width = job.imageMetadata.width;
			compressionState.height = job.imageMetadata.height;
		}

		await compressOnce(job, compressionState, globalOptions);

		const attemptFileStats = fs.statSync(job.workingPaths.tmpImagePath);
		const attemptFileSize = attemptFileStats ? attemptFileStats.size : 0;
		jobLoggerInfo(
			job,
			`Compression attempt ${compressionState.i + 1} size: ${attemptFileSize} bytes`,
		);
		jobLoggerInfo(
			job,
			`Compression attempt ${compressionState.i + 1} efficiency: ${(attemptFileSize / job.options.basic.sizeCap).toFixed(5)}`,
		);
		if (attemptFileSize < job.options.basic.sizeCap) {
			try {
				fs.renameSync(
					job.workingPaths.tmpImagePath,
					job.workingPaths.compressedPath,
				);
			} catch (_) {
				fs.copyFileSync(
					job.workingPaths.tmpImagePath,
					job.workingPaths.compressedPath,
				);
				fs.rmSync(job.workingPaths.tmpImagePath);
			}
			return job.workingPaths.compressedPath;
		} else if (compressionState.i + 1 >= job.options.basic.maxIterations) {
			throw new Error(
				`Unable to compress image as final attempt size ${attemptFileSize} bytes is still ${job.options.basic.sizeCap - attemptFileSize} bytes too large.`,
			);
		}
	}
	throw new Error("Unable to compress image");
}

async function compressOnce(
	job: Job,
	compressionState: CompressionState,
	_globalOptions?: JobOptions,
) {
	return new Promise((resolve, reject) => {
		jobLoggerInfo(
			job,
			`Attempt ${compressionState.i + 1} Width: ${compressionState.width} pixels`,
		);
		jobLoggerInfo(
			job,
			`Attempt ${compressionState.i + 1} Height: ${compressionState.height} pixels`,
		);
		jobLoggerInfo(
			job,
			`Attempt ${compressionState.i + 1} Quality: ${compressionState.quality}`,
		);
		const input = fs.createReadStream(job.file.path);
		const output = fs.createWriteStream(job.workingPaths.tmpImagePath);
		output.addListener("close", () => {
			input.close();
			resolve(null);
		});
		input.addListener("error", (e) => {
			reject(e);
		});
		output.addListener("error", (e) => {
			reject(e);
		});

		input
			.pipe(
				sharp()
					.resize(compressionState.width, compressionState.height)
					.webp({ quality: compressionState.quality }),
			)
			.pipe(output);
	});
}
