import {
	audioEncoderSettings,
	videoContainerSettings,
	audioContainerSettings,
	regexPatternTime,
} from "../constants";
import type I18n from "../i18n";
import {
	jobLoggerError,
	jobLoggerInfo,
	JobType,
	type JobOptions,
	type Stream,
} from "../job";
import { type Job } from "../job";
import path from "node:path";
import fs from "node:fs";
import type Exec from "../exec";
import {
	handleStartEndTimes,
	joinFilters,
	parseTime,
	type Filter,
} from "./helpers";

const REPLAY_GAIN_REGEX = /[^\d+-.]/g;

// Main function to compress a given audio file
export default async function compressAudio(
	i18n: I18n,
	exec: Exec,
	job: Job,
	globalOptions?: JobOptions,
): Promise<string> {
	if (job.type !== JobType.AUDIO && job.type !== JobType.VIDEO) {
		throw new Error(
			`Unprocessable job type ${job.type} for audio compressor`,
		);
	}
	if (!job.probeData) {
		throw new Error("Cannot read FFprobe output");
	}
	const videoContainer =
		audioEncoderSettings[job.options.basic.audioEncoder]
			.defaultVideoContainer;
	job.workingPaths.compressedPathPreAudio = path.join(
		job.workingPaths.tmpDir,
		"audioCompressed",
	);
	let cappedFileSize = 0;
	let isForVideo = false;
	job.workingPaths.videoPathAudio = path.join(
		job.workingPaths.tmpDir,
		"videoAudio",
	);
	let finalFileContainer;
	if (job.type === JobType.VIDEO && !job.options.basic.stripVideo) {
		isForVideo = true;
	}
	if (!isForVideo) {
		finalFileContainer = job.options.basic.sendAsVideo
			? videoContainerSettings[videoContainer]
			: audioContainerSettings[job.options.basic.audioFileFormat!];
		job.workingPaths.compressedPathAudio = path.join(
			job.fileOutput.path,
			`${job.file.parsed.base}.compressed.${
				finalFileContainer.fileTypeExtension
			}`,
		);
	} else {
		finalFileContainer =
			audioContainerSettings[
				audioEncoderSettings[job.options.basic.audioEncoder]
					.defaultContainer
			];
		// We are compressing audio for inclusion in a video, so final file should be in a tmp directory
		job.workingPaths.compressedPathAudio = job.workingPaths.tmpAudioPath;
		job.options.basic.sendAsVideo = false;
		cappedFileSize = job.sizeCapAudio;
	}
	jobLoggerInfo(job, i18n.format("CALCULATING"));
	const audioStreamIndex = job.options.track.audioTrack
		? job.options.track.audioTrack
		: job.defaultAudioTrack;
	const audioStream = job.probeData.streams[audioStreamIndex] as Stream;
	let compressionPass = 1;
	const audioFiltersPass1: Filter[] = [];
	const audioFiltersPass2: Filter[] = [];
	let twoPassCompression = false;
	const originalDuration = job.probeData.format.duration
		? parseFloat(job.probeData.format.duration)
		: 0;
	const bitDepth = audioStream.bits_per_raw_sample
		? parseInt(audioStream.bits_per_raw_sample)
		: null;
	let useReplaygain = globalOptions?.useReplaygain ?? false;
	let replaygainTrackGain: number | null = null;
	let replaygainTrackPeak: number | null = null;
	let replaygainAlbumGain: number | null = null;
	let replaygainAlbumPeak: number | null = null;
	let audioAdjustmentValue = 0;
	if (job.options.basic.normalizeAudio && useReplaygain) {
		if (job.probeData.format.tags) {
			try {
				replaygainTrackGain = Number(
					(
						job.probeData.format.tags
							.replaygain_track_gain as string
					).replaceAll(REPLAY_GAIN_REGEX, ""),
				);
			} catch (e) {
				jobLoggerError(
					job,
					"Error while reading ReplayGain track gain",
					e,
				);
			}
			try {
				replaygainTrackPeak =
					Math.log10(
						Number(
							(
								job.probeData.format.tags
									.replaygain_track_peak as string
							).replaceAll(REPLAY_GAIN_REGEX, ""),
						),
					) * 20;
			} catch (e) {
				jobLoggerError(
					job,
					"Error while reading ReplayGain track peak",
					e,
				);
			}
			try {
				replaygainAlbumGain = Number(
					(
						job.probeData.format.tags
							.replaygain_album_gain as string
					).replaceAll(REPLAY_GAIN_REGEX, ""),
				);
			} catch (e) {
				jobLoggerError(
					job,
					"Error while reading ReplayGain album gain",
					e,
				);
			}
			try {
				replaygainAlbumPeak =
					Math.log10(
						Number(
							(
								job.probeData.format.tags
									.replaygain_album_peak as string
							).replaceAll(REPLAY_GAIN_REGEX, ""),
						),
					) * 20;
			} catch (e) {
				jobLoggerError(
					job,
					"Error while reading ReplayGain album peak",
					e,
				);
			}
			if (
				(replaygainAlbumGain != null && replaygainAlbumPeak != null) ||
				(replaygainTrackGain != null && replaygainTrackPeak != null)
			) {
				if (
					replaygainAlbumGain != null &&
					replaygainAlbumPeak != null
				) {
					if (replaygainAlbumGain <= 0) {
						audioAdjustmentValue = replaygainAlbumGain;
					} else {
						audioAdjustmentValue = Math.min(
							-1 * replaygainAlbumPeak,
							replaygainAlbumGain,
						);
					}
				} else if (
					replaygainTrackGain != null &&
					replaygainTrackPeak != null
				) {
					if (replaygainTrackGain <= 0) {
						audioAdjustmentValue = replaygainTrackGain;
					} else {
						audioAdjustmentValue = Math.min(
							-1 * replaygainTrackPeak,
							replaygainTrackGain,
						);
					}
				} else {
					useReplaygain = false;
				}
			} else {
				useReplaygain = false;
			}
		} else {
			useReplaygain = false;
		}
	}
	if (job.options.basic.normalizeAudio) {
		if (useReplaygain) {
			jobLoggerInfo(
				job,
				`Normalizing audio with ReplayGain by: ${audioAdjustmentValue}dB`,
			);
			audioFiltersPass1.push(`volume=${audioAdjustmentValue}dB`);
			audioFiltersPass2.push(`volume=${audioAdjustmentValue}dB`);
		} else {
			twoPassCompression = true;
			audioFiltersPass1.push(
				"loudnorm=I=-24:LRA=11:TP=-2:print_format=json",
			);
		}
	}
	const numChannels = audioStream.channels
		? parseInt(audioStream.channels)
		: null;
	if (originalDuration <= 0) throw new Error("Invalid file duration");
	const { startSeconds, endSeconds, duration } = handleStartEndTimes(
		parseTime(job.options.basic.startTimestamp),
		parseTime(job.options.basic.endTimestamp),
		originalDuration,
	);
	let emptyVideoSize = 0;
	if (job.options.basic.sendAsVideo) {
		// endSeconds = startSeconds + duration; //TODO Validate behavior
		jobLoggerInfo(
			job,
			i18n.format("COMPRESSING_AUDIO_PASS_PERCENT", compressionPass, "0"),
		);
		const ffmpegArgs: string[] = [
			"-y",
			"-t",
			duration.toString(),
			"-f",
			"lavfi",
			"-i",
			"color=c=black:s=256x144",
			"-c:v",
			"libx264",
			"-tune",
			"stillimage",
			"-pix_fmt",
			"yuv420p",
			"-vsync",
			"vfr",
			"-r",
			"1",
			job.workingPaths.videoPathAudio.replaceAll("\\", "/"),
		];
		job.logs.push(
			`[${job.file.parsed.base}] Running FFmpeg with ${ffmpegArgs.join(" ")}`,
		);
		await exec.runWithArgs("ffmpeg", ffmpegArgs);
		if (fs.existsSync(job.workingPaths.videoPathAudio)) {
			const videoStats = fs.statSync(job.workingPaths.videoPathAudio);
			emptyVideoSize = videoStats ? videoStats.size : 0;
			jobLoggerInfo(job, `Empty video size: ${emptyVideoSize} bytes`);
		} else {
			throw new Error("Cannot find FFmpeg output");
		}
	}

	if (!isForVideo) {
		cappedFileSize =
			Math.floor(job.options.basic.sizeCap) - 10000 - emptyVideoSize;
	}
	let audioBitrate = Math.floor((cappedFileSize * 8) / duration);
	audioBitrate =
		audioEncoderSettings[job.options.basic.audioEncoder].encoderOptions[
			isForVideo
				? "bitRateMinClampVideoFunction"
				: "bitRateMinClampFunction"
		](audioBitrate);
	const outputChannels = audioEncoderSettings[
		job.options.basic.audioEncoder
	].encoderOptions.numChannelsFunction(audioBitrate, numChannels as number);
	audioBitrate = audioEncoderSettings[
		job.options.basic.audioEncoder
	].encoderOptions.bitRateMaxClampFunction(audioBitrate, outputChannels);
	const outputBitDepth = audioEncoderSettings[
		job.options.basic.audioEncoder
	].encoderOptions.bitDepthFunction(
		audioBitrate,
		outputChannels,
		bitDepth as number,
	);
	if (
		outputBitDepth &&
		(outputBitDepth < (bitDepth as number) || !bitDepth)
	) {
		audioFiltersPass1.push(
			`aresample=osf=s${outputBitDepth}:dither_method=triangular_hp`,
		);
		audioFiltersPass2.push(
			`aresample=osf=s${outputBitDepth}:dither_method=triangular_hp`,
		);
	}
	const fileStats = fs.statSync(job.file.path);
	jobLoggerInfo(
		job,
		`Original file size: ${fileStats ? fileStats.size : 0} bytes`,
	);
	jobLoggerInfo(job, `Max file size: ${cappedFileSize} bytes`);
	jobLoggerInfo(job, `Filed length: ${originalDuration} seconds`);
	jobLoggerInfo(job, `Clipped length: ${duration} seconds`);
	jobLoggerInfo(job, `Target bitrate: ${audioBitrate} bits/second`);
	jobLoggerInfo(job, `Number of channels: ${numChannels} channels`);
	jobLoggerInfo(job, `Number of output channels: ${outputChannels} channels`);
	jobLoggerInfo(
		job,
		`Target audio bitrate per channel: ${audioBitrate / outputChannels} bits/second`,
	);
	jobLoggerInfo(job, `Bit depth: ${bitDepth} bits`);
	jobLoggerInfo(
		job,
		`Output bit depth: ${outputBitDepth ? outputBitDepth : bitDepth} bits`,
	);
	jobLoggerInfo(
		job,
		i18n.format("COMPRESSING_AUDIO_PASS_PERCENT", compressionPass, "0"),
	);
	const ffmpegArgs: string[] = [
		"-y",
		...(startSeconds > 0 ? ["-ss", startSeconds.toString()] : []),
		"-vn",
		"-i",
		job.file.path.replaceAll("\\", "/"),
		...(job.options.basic.sendAsVideo
			? ["-i", job.workingPaths.videoPathAudio.replaceAll("\\", "/")]
			: []),
		...(endSeconds > 0 ? ["-to", endSeconds.toString()] : []),
		"-b:a",
		audioBitrate.toString(),
		"-maxrate",
		audioBitrate.toString(),
		"-bufsize",
		(audioBitrate / 2).toString(),
		"-sn",
		"-map_chapters",
		"-1",
		"-c:a",
		job.options.basic.audioEncoder,
		"-map",
		`0:${audioStreamIndex}`,
		...joinFilters(audioFiltersPass1, false, audioStreamIndex, "a"),
		"-ac",
		outputChannels.toString(),
		...(job.options.basic.sendAsVideo ? ["-map", "1:v", "-shortest"] : []),
		"-f",
		...(twoPassCompression
			? ["null", process.platform === "win32" ? "NUL" : "/dev/null"]
			: [
					finalFileContainer.containerFormat,
					job.workingPaths.compressedPathPreAudio.replaceAll(
						"\\",
						"/",
					),
				]),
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
								"COMPRESSING_AUDIO_PASS_PERCENT",
								compressionPass,
								percent ? percent : 0,
							),
						);
					}
				} catch (e) {
					jobLoggerError(job, e);
				}
			},
		},
		...(job.options.basic.normalizeAudio && !useReplaygain
			? [
					{
						filter: (str: string) => {
							return str.includes("[Parsed_loudnorm_");
						},
						process: (str: string) => {
							try {
								const dataStr = str.substring(
									str.indexOf("\n") + 1,
								);
								const dataJson = JSON.parse(dataStr);
								jobLoggerInfo(
									job,
									`Loudnorm Output: ${JSON.stringify(dataJson)}`,
								);
								audioFiltersPass2.push(
									[
										"loudnorm=I=-24",
										"LRA=11",
										"TP=-2",
										`measured_I=${dataJson.input_i}`,
										`measured_LRA=${dataJson.input_lra}`,
										`measured_TP=${dataJson.input_tp}`,
										`measured_thresh=${dataJson.input_thresh}`,
										`offset=${dataJson.target_offset}`,
										`linear=${!(
											dataJson.normalization_type ===
											"dynamic"
										)}`,
									].join(":"),
								);
							} catch (e) {
								jobLoggerError(job, e);
							}
						},
					},
				]
			: []),
	]);
	if (twoPassCompression) {
		compressionPass++;
		jobLoggerInfo(
			job,
			i18n.format("COMPRESSING_AUDIO_PASS_PERCENT", compressionPass, "0"),
		);
		const ffmpegArgs: string[] = [
			"-y",
			...(startSeconds > 0 ? ["-ss", startSeconds.toString()] : []),
			"-vn",
			"-i",
			job.file.path.replaceAll("\\", "/"),
			...(job.options.basic.sendAsVideo
				? ["-i", job.workingPaths.videoPathAudio.replaceAll("\\", "/")]
				: []),
			...(endSeconds > 0 ? ["-to", endSeconds.toString()] : []),
			"-b:a",
			audioBitrate.toString(),
			"-maxrate",
			audioBitrate.toString(),
			"-bufsize",
			(audioBitrate / 2).toString(),
			"-sn",
			"-map_chapters",
			"-1",
			"-c:a",
			job.options.basic.audioEncoder,
			"-map",
			`0:${audioStreamIndex}`,
			...joinFilters(audioFiltersPass2, false, audioStreamIndex, "a"),
			"-ac",
			outputChannels.toString(),
			...(job.options.basic.sendAsVideo
				? ["-map", "1:v", "-shortest"]
				: []),
			"-f",
			finalFileContainer.containerFormat,
			job.workingPaths.compressedPathPreAudio.replaceAll("\\", "/"),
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
									"COMPRESSING_AUDIO_PASS_PERCENT",
									compressionPass,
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
	}
	if (fs.existsSync(job.workingPaths.compressedPathPreAudio)) {
		let audioStats = fs.statSync(job.workingPaths.compressedPathPreAudio);
		let audioSize = audioStats ? audioStats.size : 0;
		const originalAudioSize = audioSize;
		const expectedSize = duration * (audioBitrate / 8);
		jobLoggerInfo(job, `Expected audio size: ${expectedSize} bytes`);
		jobLoggerInfo(job, `Final audio size: ${audioSize} bytes`);
		jobLoggerInfo(
			job,
			`Expected to actual ratio: ${(audioSize / expectedSize).toFixed(5)}`,
		);
		const maxCompressionPasses = globalOptions?.maxIterations
			? globalOptions?.maxIterations
			: compressionPass + 3;
		compressionPass++;
		for (; compressionPass <= maxCompressionPasses; compressionPass++) {
			if (audioSize > cappedFileSize) {
				const sizeDiff =
					originalAudioSize -
					cappedFileSize +
					Math.pow(10, compressionPass - 2) * 5000;
				const audioBitrateDiff = (sizeDiff * 8) / duration;
				const audioBitrateAdjusted = Math.floor(
					audioBitrate - audioBitrateDiff,
				);
				jobLoggerInfo(
					job,
					`Adjusted target bitrate: ${audioBitrateAdjusted} bits/second`,
				);
				jobLoggerInfo(
					job,
					`Adjusted target audio bitrate per channel: ${audioBitrateAdjusted / outputChannels} bits/second`,
				);
				jobLoggerInfo(
					job,
					i18n.format(
						"COMPRESSING_AUDIO_PASS_PERCENT",
						compressionPass,
						"0",
					),
				);
				const ffmpegArgs: string[] = [
					"-y",
					...(startSeconds > 0
						? ["-ss", startSeconds.toString()]
						: []),
					"-vn",
					"-i",
					job.file.path.replaceAll("\\", "/"),
					...(job.options.basic.sendAsVideo
						? [
								"-i",
								job.workingPaths.videoPathAudio.replaceAll(
									"\\",
									"/",
								),
							]
						: []),
					...(endSeconds > 0 ? ["-to", endSeconds.toString()] : []),
					"-b:a",
					audioBitrateAdjusted.toString(),
					"-maxrate",
					audioBitrateAdjusted.toString(),
					"-bufsize",
					(audioBitrateAdjusted / 2).toString(),
					"-sn",
					"-map_chapters",
					"-1",
					"-c:a",
					job.options.basic.audioEncoder,
					"-map",
					`0:${audioStreamIndex}`,
					...joinFilters(
						twoPassCompression
							? audioFiltersPass2
							: audioFiltersPass1,
						false,
						audioStreamIndex,
						"a",
					),
					"-ac",
					outputChannels.toString(),
					...(job.options.basic.sendAsVideo
						? ["-map", "1:v", "-shortest"]
						: []),
					"-f",
					finalFileContainer.containerFormat,
					job.workingPaths.compressedPathPreAudio.replaceAll(
						"\\",
						"/",
					),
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
									const timeStrParts = (
										timeStr[1] as string
									).split(":");
									const elapsedTime =
										parseFloat(timeStrParts[0] as string) *
											360 +
										parseFloat(timeStrParts[1] as string) *
											60 +
										parseFloat(timeStrParts[2] as string);
									const percent = Math.round(
										(elapsedTime / duration) * 100,
									);
									jobLoggerInfo(
										job,
										i18n.format(
											"COMPRESSING_AUDIO_PASS_PERCENT",
											compressionPass,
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
				if (fs.existsSync(job.workingPaths.compressedPathPreAudio)) {
					audioStats = fs.statSync(
						job.workingPaths.compressedPathPreAudio,
					);
					audioSize = audioStats ? audioStats.size : 0;
					const expectedSize = duration * (audioBitrateAdjusted / 8);
					jobLoggerInfo(
						job,
						`Expected audio size: ${expectedSize} bytes`,
					);
					jobLoggerInfo(job, `Final audio size: ${audioSize} bytes`);
					jobLoggerInfo(
						job,
						`Expected to actual ratio: ${(audioSize / expectedSize).toFixed(5)}`,
					);
				} else {
					throw new Error("Cannot find FFmpeg output");
				}
			} else {
				break;
			}
		}
		try {
			fs.renameSync(
				job.workingPaths.compressedPathPreAudio,
				job.workingPaths.compressedPathAudio,
			);
		} catch (_) {
			fs.copyFileSync(
				job.workingPaths.compressedPathPreAudio,
				job.workingPaths.compressedPathAudio,
			);
			fs.rmSync(job.workingPaths.compressedPathPreAudio);
		}
	} else {
		throw new Error("Cannot find FFmpeg output");
	}
	if (fs.existsSync(job.workingPaths.compressedPathAudio)) {
		const finalFileStats = fs.statSync(
			job.workingPaths.compressedPathAudio,
		);
		const finalFileSize = finalFileStats ? finalFileStats.size : 0;
		jobLoggerInfo(job, `Final file size: ${finalFileSize} bytes`);
		jobLoggerInfo(job, `Upload size cap: ${cappedFileSize} bytes`);
		jobLoggerInfo(
			job,
			`Upload cap efficiency: ${(finalFileSize / cappedFileSize).toFixed(5)}`,
		);
		if (finalFileSize > cappedFileSize) {
			const ffprobeOut = await exec.execWithArgs("ffprobe", [
				"-v",
				"error",
				"-show_format",
				"-show_streams",
				"-print_format",
				"json",
				job.workingPaths.compressedPathAudio.replaceAll("\\", "/"),
			]);
			job.probeDataFinalRaw = ffprobeOut.stdout;
			job.probeDataFinal = JSON.parse(ffprobeOut.stdout);
			throw new Error("File bigger than allowed");
		}
		return job.workingPaths.compressedPathAudio;
	} else {
		throw new Error("Cannot find FFmpeg output");
	}
}
