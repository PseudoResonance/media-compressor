import {
	hdrColorPrimaries,
	imageSubtitleFormats,
	regexPatternCrop,
	regexPatternProgress,
	regexPatternTime,
	videoContainerSettings,
	videoEncoderSettings,
} from "../constants";
import type I18n from "../i18n";
import { JobType, type Job } from "../job";
import path from "node:path";
import compressAudio from "./audio";
import {
	jobLoggerError,
	jobLoggerInfo,
	type JobOptions,
	type Stream,
} from "../job";
import type Exec from "../exec";
import fs from "node:fs";
import {
	handleStartEndTimes,
	joinFilters,
	parseTime,
	type Filter,
} from "./helpers";

// Main function to compress a given video
export default async function compressVideo(
	i18n: I18n,
	exec: Exec,
	job: Job,
	globalOptions?: JobOptions,
): Promise<string> {
	if (job.type !== JobType.VIDEO) {
		throw new Error(
			`Unprocessable job type ${job.type} for video compressor`,
		);
	}
	if (!job.probeData) {
		throw new Error("Cannot read FFprobe output");
	}
	// Sanity checks
	let stripAudio =
		job.options.basic.stripAudio && job.options.basic.stripVideo
			? false
			: job.options.basic.stripAudio;
	const stripVideo =
		job.options.basic.stripAudio && job.options.basic.stripVideo
			? false
			: job.options.basic.stripVideo;
	if (stripVideo) {
		return compressAudio(i18n, exec, job, globalOptions);
	}

	const videoContainer =
		videoEncoderSettings[job.options.basic.videoEncoder].defaultContainer;
	job.workingPaths.tmpSubtitlePath = path.join(
		job.workingPaths.tmpDir,
		"subtitle",
	);
	job.workingPaths.tmpAudioPath = path.join(job.workingPaths.tmpDir, "audio");
	job.workingPaths.tmpVideoPath = path.join(job.workingPaths.tmpDir, "video");
	job.workingPaths.tmpVideoTwoPassDirPath = path.join(
		job.workingPaths.tmpDir,
		"twopass",
	);
	fs.mkdirSync(job.workingPaths.tmpVideoTwoPassDirPath, { recursive: true });
	job.workingPaths.tmpVideoTwoPassPath = path.join(
		job.workingPaths.tmpVideoTwoPassDirPath,
		"log",
	);
	job.workingPaths.compressedPathPre = path.join(
		job.workingPaths.tmpDir,
		"videoCompressed",
	);
	fs.mkdirSync(job.fileOutput.path, { recursive: true });
	job.workingPaths.compressedPath = path.join(
		job.fileOutput.path,
		`${job.file.parsed.base}.compressed.${
			videoContainerSettings[job.options.basic.videoFileFormat]
				.fileTypeExtension
		}`,
	);
	jobLoggerInfo(job, i18n.format("CALCULATING"));
	let requireMultipass =
		videoEncoderSettings[job.options.basic.videoEncoder].multipass;
	const audioStreamIndex = job.options.track.audioTrack
		? job.options.track.audioTrack
		: job.defaultAudioTrack;
	const audioStream = job.probeData.streams[audioStreamIndex] as
		| Stream
		| undefined;
	const videoStreamIndex = job.options.track.videoTrack
		? job.options.track.videoTrack
		: job.defaultVideoTrack;
	const videoStream = job.probeData.streams[videoStreamIndex] as Stream;
	const subtitleStreamIndex = job.options.track.subtitleTrack
		? job.options.track.subtitleTrack
		: job.defaultSubtitleTrack;
	const subtitleStream = job.probeData.streams[subtitleStreamIndex] as
		| Stream
		| undefined;
	if (audioStreamIndex < 0) stripAudio = true;
	const videoFiltersPass1: Filter[] = [];
	const videoFiltersPass2: Filter[] = [];
	let videoFiltersComplex = false;
	const cappedFileSize = Math.floor(job.options.basic.sizeCap) - 150000;
	const frameRateMatchesSplit = videoStream.r_frame_rate
		? videoStream.r_frame_rate.split("/")
		: null;
	const originalDuration = job.probeData.format.duration
		? parseFloat(job.probeData.format.duration)
		: 0;
	const originalHeight = videoStream.height
		? parseInt(videoStream.height)
		: null;
	const originalWidth = videoStream.width
		? parseInt(videoStream.width)
		: null;
	const colorPrimaries = videoStream.color_primaries
		? videoStream.color_primaries
		: null;
	const frameRate =
		frameRateMatchesSplit && frameRateMatchesSplit.length > 1
			? parseFloat(frameRateMatchesSplit[0] as string) /
				parseFloat(frameRateMatchesSplit[1] as string)
			: null;
	if (originalDuration == 0) {
		throw new Error("Invalid file duration");
	}
	const { startSeconds, endSeconds, duration } = handleStartEndTimes(
		parseTime(job.options.basic.startTimestamp),
		parseTime(job.options.basic.endTimestamp),
		originalDuration,
	);
	if (job.options.basic.deinterlace) {
		videoFiltersPass1.push("yadif=mode=1");
		videoFiltersPass2.push("yadif=mode=1");
	}
	const isHDR = hdrColorPrimaries.includes(colorPrimaries as string);
	if (isHDR) {
		videoFiltersPass1.push(
			"zscale=transfer=linear,tonemap=hable,zscale=transfer=bt709",
		);
		videoFiltersPass2.push(
			"zscale=transfer=linear,tonemap=hable,zscale=transfer=bt709",
		);
	}
	if (job.options.track.burnSubtitles && subtitleStream) {
		if (imageSubtitleFormats.includes(subtitleStream.codec_name)) {
			videoFiltersPass1.push({
				inputs: ["", `[0:${subtitleStreamIndex}]`],
				filter: "overlay",
				outputs: [""],
			});
			videoFiltersPass2.push({
				inputs: ["", `[0:${subtitleStreamIndex}]`],
				filter: "overlay",
				outputs: [""],
			});
			videoFiltersComplex = true;
		} else {
			const ffmpegArgs: string[] = [
				"-y",
				...(startSeconds > 0 ? ["-ss", startSeconds.toString()] : []),
				"-i",
				job.file.path.replaceAll("\\", "/"),
				...(endSeconds > 0 ? ["-to", endSeconds.toString()] : []),
				"-map",
				`0:${subtitleStreamIndex}`,
				"-f",
				"ass",
				job.workingPaths.tmpSubtitlePath,
			];
			job.logs.push(
				`[${job.file.parsed.base}] Running FFmpeg with ${ffmpegArgs.join(" ")}`,
			);
			await exec.runWithArgs("ffmpeg", ffmpegArgs, []);
			videoFiltersPass1.push(
				`ass='${job.workingPaths.tmpSubtitlePath
					.replaceAll("\\", "/")
					.replaceAll(":", "\\:")
					.replaceAll("%", "\\%")}'`,
			);
			videoFiltersPass2.push(
				`ass='${job.workingPaths.tmpSubtitlePath
					.replaceAll("\\", "/")
					.replaceAll(":", "\\:")
					.replaceAll("%", "\\%")}'`,
			);
		}
	}
	const autoCropSettings = [-1, -1, -1, -1];
	if (job.options.basic.autoCrop) {
		requireMultipass = true;
		videoFiltersPass1.push("cropdetect=round=2");
		videoFiltersPass2.push("CROPDETECTPLACEHOLDER");
	}
	if (job.options.basic.interlace) {
		videoFiltersPass1.push("interlace=lowpass=2");
		videoFiltersPass2.push("interlace=lowpass=2");
	}
	const fileStats = fs.statSync(job.file.path);
	jobLoggerInfo(
		job,
		`Original file size: ${fileStats ? fileStats.size : 0} bytes`,
	);
	jobLoggerInfo(job, `Max file size: ${job.options.basic.sizeCap} bytes`);
	jobLoggerInfo(job, `Target max file size: ${cappedFileSize} bytes`);
	jobLoggerInfo(job, `File length: ${originalDuration} seconds`);
	jobLoggerInfo(job, `Clipped length: ${duration} seconds`);
	jobLoggerInfo(job, `Video width: ${originalWidth} pixels`);
	jobLoggerInfo(job, `Video height: ${originalHeight} pixels`);
	jobLoggerInfo(job, `Frame rate: ${frameRate} fps`);
	jobLoggerInfo(
		job,
		`Color primaries: ${colorPrimaries} ${isHDR ? "(HDR)" : "(SDR)"}`,
	);
	let audioSize = 0;
	let videoSize = cappedFileSize;
	if (!stripAudio && audioStream) {
		const audioPercentage =
			videoEncoderSettings[job.options.basic.videoEncoder].encoderPresets[
				job.options.basic.videoEncoderPreset
			].audioFilePercent;
		audioSize = Math.floor(cappedFileSize * audioPercentage);
		videoSize = cappedFileSize - audioSize;
		jobLoggerInfo(job, `Original audio size target ${audioSize} bytes`);
	}
	jobLoggerInfo(job, `Original video size target ${videoSize} bytes`);
	let maxFrameRate: number | null = frameRate;
	if (
		!frameRate ||
		(job.options.basic.maxFps && job.options.basic.maxFps < frameRate)
	) {
		maxFrameRate = job.options.basic.maxFps ?? null;
		videoFiltersPass1.push(`fps=fps=${maxFrameRate}`);
		videoFiltersPass2.push(`fps=fps=${maxFrameRate}`);
	}
	const videoBitrate = videoEncoderSettings[
		job.options.basic.videoEncoder
	].videoBitrateFunction(Math.floor((videoSize * 8) / duration));
	const bitrateArguments: string[] =
		videoEncoderSettings[
			job.options.basic.videoEncoder
		].videoBitrateFlagsFunction(videoBitrate);
	let maxVideoHeight =
		videoEncoderSettings[job.options.basic.videoEncoder].encoderPresets[
			job.options.basic.videoEncoderPreset
		].videoHeightCapFunction(videoBitrate);
	if (
		!originalHeight ||
		(job.options.basic.maxHeight &&
			job.options.basic.maxHeight < originalHeight)
	) {
		maxVideoHeight = job.options.basic.maxHeight;
	}
	if (
		(!originalHeight && maxVideoHeight) ||
		(maxVideoHeight as number) < (originalHeight as number)
	) {
		videoFiltersPass1.push(
			`scale=-1:${maxVideoHeight},scale=trunc(iw/2)*2:${maxVideoHeight}`,
		);
		videoFiltersPass2.push(
			`scale=-1:${maxVideoHeight},scale=trunc(iw/2)*2:${maxVideoHeight}`,
		);
	}
	jobLoggerInfo(job, `Max frame rate: ${maxFrameRate} fps`);
	jobLoggerInfo(job, `Target video bitrate: ${videoBitrate} bits/second`);
	jobLoggerInfo(job, `Max frame height: ${maxVideoHeight} pixels`);
	jobLoggerInfo(
		job,
		`Output frame height: ${
			(!originalHeight && maxVideoHeight) ||
			(maxVideoHeight as number) < (originalHeight as number)
				? maxVideoHeight
				: originalHeight
		} pixels`,
	);
	if (requireMultipass) {
		jobLoggerInfo(
			job,
			i18n.format("COMPRESSING_VIDEO_PASS_PERCENT", "1", "0"),
		);
		const ffmpegArgs: string[] = [
			"-y",
			...(startSeconds > 0 ? ["-ss", startSeconds.toString()] : []),
			"-canvas_size",
			`${originalWidth}x${originalHeight}`,
			"-i",
			job.file.path.replaceAll("\\", "/"),
			...(endSeconds > 0 ? ["-to", endSeconds.toString()] : []),
			...bitrateArguments,
			...joinFilters(
				videoFiltersPass1,
				videoFiltersComplex,
				videoStreamIndex,
				"v",
			),
			"-an",
			"-sn",
			"-map_chapters",
			"-1",
			...(videoFiltersComplex
				? ["-map", "[out]"]
				: ["-map", `0:${videoStreamIndex}`]),
			"-pix_fmt",
			"yuv420p",
			"-vsync",
			"vfr",
			"-c:v",
			job.options.basic.videoEncoder,
			...videoEncoderSettings[job.options.basic.videoEncoder]
				.encoderFlags,
			...(videoEncoderSettings[job.options.basic.videoEncoder].multipass
				? [
						"-pass",
						"1",
						"-passlogfile",
						job.workingPaths.tmpVideoTwoPassPath,
					]
				: []),
			"-f",
			"null",
			process.platform === "win32" ? "NUL" : "/dev/null",
		];
		job.logs.push(
			`[${job.file.parsed.base}] Running FFmpeg with ${ffmpegArgs.join(" ")}`,
		);
		await exec.runWithArgs("ffmpeg", ffmpegArgs, [
			{
				filter: (str) => {
					return str.includes("time=");
				},
				process: (str) => {
					try {
						const timeStr = regexPatternTime.exec(str);
						if (timeStr && timeStr.length > 1) {
							const timeStrParts = (timeStr[1] as string).split(
								":",
							);
							const elapsedTime =
								parseFloat(timeStrParts[0] as string) * 360 +
								parseFloat(timeStrParts[1] as string) * 60 +
								parseFloat(timeStrParts[2] as string);
							const percent = Math.round(
								(elapsedTime / duration) * 100,
							);
							jobLoggerInfo(
								job,
								i18n.format(
									"COMPRESSING_VIDEO_PASS_PERCENT",
									"1",
									percent ? percent : 0,
								),
							);
						}
					} catch (e) {
						jobLoggerError(job, e);
					}
				},
			},
			...(job.options.basic.autoCrop
				? [
						{
							filter: (str: string) => {
								return str.includes("crop=");
							},
							process: (str: string) => {
								try {
									const cropStr = regexPatternCrop.exec(str);
									if (cropStr && cropStr.length > 1) {
										const cropStrParts = (
											cropStr[1] as string
										).split(":");
										if (cropStrParts.length == 4) {
											const tempCropSettings =
												cropStrParts.map((val) =>
													parseInt(val),
												);
											if (
												tempCropSettings.every(
													(val) => !isNaN(val),
												)
											) {
												if (
													(tempCropSettings[0] as number) >
													(autoCropSettings[0] as number)
												) {
													autoCropSettings[0] =
														tempCropSettings[0] as number;
												}
												if (
													(tempCropSettings[1] as number) >
													(autoCropSettings[1] as number)
												) {
													autoCropSettings[1] =
														tempCropSettings[1] as number;
												}
												if (
													(tempCropSettings[2] as number) <
														(autoCropSettings[2] as number) ||
													autoCropSettings[2] == -1
												) {
													autoCropSettings[2] =
														tempCropSettings[2] as number;
												}
												if (
													(tempCropSettings[3] as number) <
														(autoCropSettings[3] as number) ||
													autoCropSettings[3] == -1
												) {
													autoCropSettings[3] =
														tempCropSettings[3] as number;
												}
											}
										}
									}
								} catch (e) {
									jobLoggerError(job, e);
								}
							},
						},
					]
				: []),
		]);
		if (
			job.options.basic.autoCrop &&
			autoCropSettings.length == 4 &&
			autoCropSettings.every((val) => typeof val !== "undefined")
		) {
			const autoCropSettingsStr = autoCropSettings.join(":");
			jobLoggerInfo(job, `Video crop settings: ${autoCropSettingsStr}`);
			for (let i = 0; i < videoFiltersPass2.length; i++) {
				if (videoFiltersPass2[i] === "CROPDETECTPLACEHOLDER")
					videoFiltersPass2[i] = `crop=${autoCropSettingsStr}`;
			}
		}
	}
	jobLoggerInfo(
		job,
		i18n.format(
			"COMPRESSING_VIDEO_PASS_PERCENT",
			requireMultipass ? "2" : "1",
			"0",
		),
	);
	const ffmpegArgs = [
		"-y",
		...(startSeconds > 0 ? ["-ss", startSeconds.toString()] : []),
		"-canvas_size",
		`${originalWidth}x${originalHeight}`,
		"-i",
		job.file.path.replaceAll("\\", "/"),
		...(endSeconds > 0 ? ["-to", endSeconds.toString()] : []),
		...bitrateArguments,
		...joinFilters(
			videoFiltersPass2,
			videoFiltersComplex,
			videoStreamIndex,
			"v",
		),
		"-an",
		"-sn",
		"-map_chapters",
		"-1",
		...(videoFiltersComplex
			? ["-map", "[out]"]
			: ["-map", `0:${videoStreamIndex}`]),
		"-pix_fmt",
		"yuv420p",
		"-vsync",
		"vfr",
		"-c:v",
		job.options.basic.videoEncoder,
		...videoEncoderSettings[job.options.basic.videoEncoder].encoderFlags,
		...(videoEncoderSettings[job.options.basic.videoEncoder].multipass
			? [
					"-pass",
					"2",
					"-passlogfile",
					job.workingPaths.tmpVideoTwoPassPath.replaceAll("\\", "/"),
				]
			: []),
		"-f",
		videoContainerSettings[videoContainer].containerFormat,
		job.workingPaths.tmpVideoPath.replaceAll("\\", "/"),
	];
	job.logs.push(
		`[${job.file.parsed.base}] Running FFmpeg with ${ffmpegArgs.join(" ")}`,
	);
	await exec.runWithArgs("ffmpeg", ffmpegArgs, [
		{
			filter: (str) => {
				return str.includes("time=");
			},
			process: (str) => {
				try {
					const timeStr = regexPatternTime.exec(str);
					if (timeStr && timeStr.length > 1) {
						const timeStrParts = (timeStr[1] as string).split(":");
						const elapsedTime =
							parseFloat(timeStrParts[0] as string) * 360 +
							parseFloat(timeStrParts[1] as string) * 60 +
							parseFloat(timeStrParts[2] as string);
						const percent = Math.round(
							(elapsedTime / duration) * 100,
						);
						jobLoggerInfo(
							job,
							i18n.format(
								"COMPRESSING_VIDEO_PASS_PERCENT",
								requireMultipass ? "2" : "1",
								percent ? percent : 0,
							),
						);
					}
				} catch (e) {
					jobLoggerError(job, e);
				}
			},
		},
	]);
	if (!fs.existsSync(job.workingPaths.tmpVideoPath)) {
		throw new Error("Cannot find FFmpeg output");
	} else {
		const fileStats = fs.statSync(job.workingPaths.tmpVideoPath);
		videoSize = fileStats ? fileStats.size : 0;
		const expectedSize = duration * (videoBitrate / 8);
		jobLoggerInfo(job, `Expected video only size: ${expectedSize} bytes`);
		jobLoggerInfo(job, `Final video only size: ${videoSize} bytes`);
		jobLoggerInfo(
			job,
			`Expected to actual ratio: ${(videoSize / expectedSize).toFixed(5)}`,
		);
		if (videoSize > job.options.basic.sizeCap) {
			throw new Error(`Video is too large!`);
		}
	}
	if (!stripAudio && audioStream) {
		try {
			audioSize = job.options.basic.sizeCap - videoSize;
			job.sizeCapAudio = audioSize;
			await compressAudio(i18n, exec, job, globalOptions);
		} catch (e) {
			throw new Error(`Error while compressing audio for video`, {
				cause: e,
			});
		}
	}
	await packageVideo(i18n, exec, job, globalOptions, { stripAudio });
	if (fs.existsSync(job.workingPaths.compressedPath)) {
		const originalFinalFileStats = fs.statSync(
			job.workingPaths.compressedPath,
		);
		const originalFinalFileSize = originalFinalFileStats
			? originalFinalFileStats.size
			: 0;
		let finalFileSize = originalFinalFileSize;
		jobLoggerInfo(job, `Final file size: ${finalFileSize} bytes`);
		jobLoggerInfo(
			job,
			`Upload size cap: ${job.options.basic.sizeCap} bytes`,
		);
		jobLoggerInfo(
			job,
			`Upload cap efficiency: ${(finalFileSize / job.options.basic.sizeCap).toFixed(5)}`,
		);
		if (finalFileSize > job.options.basic.sizeCap) {
			// Final file too large, recompress audio to shrink size
			if (!stripAudio && audioStream) {
				if (finalFileSize > job.options.basic.sizeCap) {
					for (
						let compressionPass = 2;
						compressionPass <= 4;
						compressionPass++
					) {
						const sizeDiff =
							originalFinalFileSize -
							job.options.basic.sizeCap +
							Math.pow(10, compressionPass - 2) * 8000;
						job.sizeCapAudio = audioSize - sizeDiff;
						jobLoggerInfo(
							job,
							`Audio cap reduction: ${sizeDiff} bytes`,
						);
						try {
							await compressAudio(i18n, exec, job, {
								...globalOptions,
							});
						} catch (e) {
							throw new Error(
								`Error while compressing adjusted audio for video`,
								{ cause: e },
							);
						}
						await packageVideo(i18n, exec, job, globalOptions, {
							stripAudio,
						});
						if (fs.existsSync(job.workingPaths.compressedPath)) {
							const finalFileStats = fs.statSync(
								job.workingPaths.compressedPath,
							);
							finalFileSize = finalFileStats
								? finalFileStats.size
								: 0;
							jobLoggerInfo(
								job,
								`Final file size: ${finalFileSize} bytes`,
							);
							jobLoggerInfo(
								job,
								`Upload size cap: ${job.options.basic.sizeCap} bytes`,
							);
							jobLoggerInfo(
								job,
								`Upload cap efficiency: ${(finalFileSize / job.options.basic.sizeCap).toFixed(5)}`,
							);
						}
					}
				}
			} else {
				const ffprobeOut = await exec.execWithArgs("ffprobe", [
					"-v",
					"error",
					"-show_format",
					"-show_streams",
					"-print_format",
					"json",
					job.workingPaths.compressedPath.replaceAll("\\", "/"),
				]);
				job.probeDataFinalRaw = ffprobeOut.stdout;
				job.probeDataFinal = JSON.parse(ffprobeOut.stdout);
				throw new Error("File bigger than allowed");
			}
		}
		return job.workingPaths.compressedPath;
	} else {
		throw new Error("Cannot find merged output");
	}
}

async function packageVideo(
	i18n: I18n,
	exec: Exec,
	job: Job,
	_options: JobOptions | undefined,
	workingData: { stripAudio: boolean },
) {
	if (job.type !== JobType.VIDEO) {
		throw new Error(
			`Unprocessable job type ${job.type} for video compressor packager`,
		);
	}
	if (
		!(await exec.requestAppStatus("mkvmerge")) ||
		job.options.basic.videoFileFormat != "mkv"
	) {
		jobLoggerInfo(job, i18n.format("PACKAGING"));
		const ffmpegArgs: string[] = [
			"-y",
			...(!workingData.stripAudio
				? ["-i", job.workingPaths.tmpAudioPath.replaceAll("\\", "/")]
				: []),
			"-i",
			job.workingPaths.tmpVideoPath.replaceAll("\\", "/"),
			"-c",
			"copy",
			"-f",
			videoContainerSettings[job.options.basic.videoFileFormat]
				.containerFormat,
			job.workingPaths.compressedPathPre.replaceAll("\\", "/"),
		];
		job.logs.push(
			`[${job.file.parsed.base}] Running FFmpeg with ${ffmpegArgs.join(" ")}`,
		);
		await exec.runWithArgs("ffmpeg", ffmpegArgs);
	} else {
		jobLoggerInfo(job, i18n.format("PACKAGING_PERCENT", "0"));
		const mkvmergeArgs: string[] = [
			"-o",
			job.workingPaths.compressedPathPre.replaceAll("\\", "/"),
			job.workingPaths.tmpVideoPath.replaceAll("\\", "/"),
			...(!workingData.stripAudio
				? [job.workingPaths.tmpAudioPath.replaceAll("\\", "/")]
				: []),
		];
		job.logs.push(
			`[${job.file.parsed.base}] Running MKVmerge with ${mkvmergeArgs.join(" ")}`,
		);
		await exec.runWithArgs("mkvmerge", mkvmergeArgs, [
			{
				filter: (str) => {
					return str.includes("Progress: ");
				},
				process: (str) => {
					try {
						const progressStr = regexPatternProgress.exec(str);
						if (progressStr && progressStr.length > 1)
							jobLoggerInfo(
								job,
								i18n.format(
									"PACKAGING_PERCENT",
									progressStr[1],
								),
							);
					} catch (e) {
						jobLoggerError(job, e);
					}
				},
			},
		]);
	}
	if (fs.existsSync(job.workingPaths.compressedPathPre)) {
		try {
			fs.renameSync(
				job.workingPaths.compressedPathPre,
				job.workingPaths.compressedPath,
			);
		} catch (_) {
			fs.copyFileSync(
				job.workingPaths.compressedPathPre,
				job.workingPaths.compressedPath,
			);
			fs.rmSync(job.workingPaths.compressedPathPre);
		}
	} else {
		throw new Error("Cannot find merged output");
	}
}
