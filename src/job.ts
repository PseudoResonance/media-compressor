import type Option from "./options/option";
import path from "node:path";
import mime from "mime-types";
import type {
	audioContainerSettings,
	audioEncoderSettings,
	videoContainerSettings,
	videoEncoderPresets,
	videoEncoderSettings,
} from "./constants";
import type sharp from "sharp";

export enum JobType {
	IMAGE,
	VIDEO,
	AUDIO,
}

export interface OptionCategory {
	name: string;
	shown: boolean;
}

function getMimeType(path: string) {
	const type = mime.contentType(path);
	if (type === false) {
		return undefined;
	}
	console.log(type);
	return type;
}

function getJobType(type: string | undefined) {
	if (type === undefined) {
		throw new Error(`Unable to determine file mime type`);
	}
	switch (type.split("/")[0]?.toLocaleUpperCase()) {
		case "IMAGE":
			return JobType.IMAGE;
		case "VIDEO":
			return JobType.VIDEO;
		case "AUDIO":
			return JobType.AUDIO;
	}
	throw new Error(`Unsupported file mime type ${type}`);
}

export function createJob(options: {
	file: { path: string };
	fileOutput: { path: string };
}): Job {
	const parsedPath = path.parse(options.file.path);
	const mimeType = getMimeType(parsedPath.base);
	const jobType = getJobType(mimeType);
	const job = {
		...options,
		type: jobType as JobType.VIDEO, // Lazy hack for TypeScript
		file: {
			...options.file,
			parsed: parsedPath,
			mime: mimeType,
		},
		fileOutput: {
			...options.fileOutput,
			parsed: path.parse(options.fileOutput.path),
		},
		workingPaths: {
			tmpDir: "",
			tmpImagePath: "",
			tmpSubtitlePath: "",
			tmpAudioPath: "",
			tmpVideoPath: "",
			tmpVideoTwoPassDirPath: "",
			tmpVideoTwoPassPath: "",
			videoPathAudio: "",
			compressedPathPre: "",
			compressedPathPreAudio: "",
			compressedPath: "",
			compressedPathAudio: "",
		},
		sizeCapAudio: 0,
		optionsCategories: {},
		optionsPrompts: {},
		options: createJobOptions(jobType) as UserOptionsVideo, // Lazy hack for TypeScript
		imageMetadata: undefined,
		probeDataRaw: "",
		probeData: undefined,
		probeDataFinalRaw: "",
		probeDataFinal: undefined,
		videoTrackIds: [],
		audioTrackIds: [],
		subtitleTrackIds: [],
		otherTrackIds: [],
		defaultVideoTrack: -1,
		defaultAudioTrack: -1,
		defaultSubtitleTrack: -1,
		startCompressionTime: undefined,
		endCompressionTime: undefined,
		logs: [],
	};
	return job;
}

function createJobOptions(type: JobType): UserOptions {
	switch (type) {
		case JobType.IMAGE:
			return {
				basic: {
					sizeCap: 0,
					maxIterations: 0,
					minPixels: 0,
					qualityStep: 0,
				},
				track: {},
			};
		case JobType.VIDEO:
			return {
				basic: {
					sizeCap: 0,
					startTimestamp: "",
					endTimestamp: "",
					sendAsVideo: false,
					stripAudio: false,
					stripVideo: false,
					videoEncoder: "libx264",
					videoEncoderPreset: "balanced",
					audioEncoder: "libopus",
					normalizeAudio: false,
					maxHeight: undefined,
					maxFps: undefined,
					interlace: false,
					deinterlace: false,
					autoCrop: false,
					videoFileFormat: "mkv",
					audioFileFormat: undefined,
				},
				track: {
					videoTrack: -1,
					audioTrack: -1,
					subtitleTrack: -1,
					burnSubtitles: false,
				},
			};
		case JobType.AUDIO:
			return {
				basic: {
					sizeCap: 0,
					startTimestamp: "",
					endTimestamp: "",
					sendAsVideo: false,
					audioEncoder: "libopus",
					normalizeAudio: false,
					audioFileFormat: "opus",
				},
				track: {
					audioTrack: -1,
				},
			};
	}
}

export interface JobOptions {
	keepTemporaryFiles?: boolean;
	useReplaygain?: boolean;
	maxIterations?: number;
}

export interface FFProbeData {
	streams: Stream[];
	format: Format;
}

export interface Format {
	duration: string;
	tags: {
		[key: string]: unknown;

		// Audio
		replaygain_track_gain?: string;
		replaygain_track_peak?: string;
		replaygain_album_gain?: string;
		replaygain_album_peak?: string;
	};
}

export interface Stream {
	[key: string]: unknown;
	codec_type: string;
	codec_name: string;
	tags: Record<string, unknown>;
	disposition: Record<string, unknown>;

	// Video
	height?: string;
	width?: string;
	r_frame_rate?: string;
	color_primaries?: string;

	// Audio
	bits_per_raw_sample?: string;
	channels?: string;
}

interface UserOptionsBase {
	basic: {
		sizeCap: number;
	};
	// eslint-disable-next-line @typescript-eslint/no-empty-object-type
	track: {};
}

type UserOptionsImage = UserOptionsBase & {
	basic: {
		minPixels: number;
		qualityStep: number;
		maxIterations: number;
	};
	// eslint-disable-next-line @typescript-eslint/no-empty-object-type
	track: {};
};

type UserOptionsAudio = UserOptionsBase & {
	basic: {
		startTimestamp: string;
		endTimestamp: string;
		sendAsVideo: boolean;
		audioEncoder: keyof typeof audioEncoderSettings;
		normalizeAudio: boolean;
		audioFileFormat: keyof typeof audioContainerSettings;
	};
	track: {
		audioTrack: number;
	};
};

type UserOptionsVideo = UserOptionsBase & {
	basic: {
		startTimestamp: string;
		endTimestamp: string;
		sendAsVideo: boolean;
		audioEncoder: keyof typeof audioEncoderSettings;
		normalizeAudio: boolean;
		stripAudio: boolean;
		stripVideo: boolean;
		videoEncoder: keyof typeof videoEncoderSettings;
		videoEncoderPreset: keyof typeof videoEncoderPresets;
		maxHeight: number | undefined;
		maxFps: number | undefined;
		interlace: boolean;
		deinterlace: boolean;
		autoCrop: boolean;
		videoFileFormat: keyof typeof videoContainerSettings;
		audioFileFormat: undefined;
	};
	track: {
		videoTrack: number;
		audioTrack: number;
		subtitleTrack: number;
		burnSubtitles: boolean;
	};
};

type UserOptions = UserOptionsImage | UserOptionsAudio | UserOptionsVideo;

interface JobBase {
	file: { path: string; parsed: path.ParsedPath; mime: string | undefined };
	fileOutput: { path: string; parsed: path.ParsedPath };
	workingPaths: {
		tmpDir: string;
		tmpImagePath: string;
		tmpSubtitlePath: string;
		tmpAudioPath: string;
		tmpVideoPath: string;
		tmpVideoTwoPassDirPath: string;
		tmpVideoTwoPassPath: string;
		videoPathAudio: string;
		compressedPathPre: string;
		compressedPathPreAudio: string;
		compressedPath: string;
		compressedPathAudio: string;
	};
	sizeCapAudio: number;
	optionsCategories: Record<string, OptionCategory>;
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	optionsPrompts: Record<string, { option: Option<any>; name: string }[]>;
	imageMetadata: sharp.Metadata | undefined;
	probeDataRaw: string;
	probeData: FFProbeData | undefined;
	probeDataFinalRaw: string;
	probeDataFinal: FFProbeData | undefined;
	videoTrackIds: number[];
	audioTrackIds: number[];
	subtitleTrackIds: number[];
	otherTrackIds: number[];
	defaultVideoTrack: number;
	defaultAudioTrack: number;
	defaultSubtitleTrack: number;
	startCompressionTime: Date | undefined;
	endCompressionTime: Date | undefined;
	logs: string[];
}

interface JobImage extends JobBase {
	type: JobType.IMAGE;
	options: UserOptionsImage;
}

interface JobVideo extends JobBase {
	type: JobType.VIDEO;
	options: UserOptionsVideo;
}

interface JobAudio extends JobBase {
	type: JobType.AUDIO;
	options: UserOptionsAudio;
}

export type Job = JobImage | JobVideo | JobAudio;

// Helper function to output to info log and save log to job data simultaneously
export function jobLoggerInfo(job: Job, ...message: unknown[]) {
	if (!Array.isArray(message)) message = [message];
	message.unshift("[" + job.file.parsed.base + "]");
	console.log(...message);
	job.logs.push(message.join(" "));
}

// Helper function to output to error log and save log to job data simultaneously
export function jobLoggerError(job: Job, ...message: unknown[]) {
	if (!Array.isArray(message)) message = [message];
	message.unshift("[" + job.file.parsed.base + "]");
	console.error(...message);
	job.logs.push(message.join(" "));
}
