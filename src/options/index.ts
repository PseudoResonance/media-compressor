import type I18n from "../i18n";
import SelectOption from "./select";
import { type Job } from "../job";
import NumberOption from "./number";
import type Exec from "../exec";
import { JobType, type OptionCategory, type Stream } from "../job";
import type Option from "./option";
import BooleanOption from "./boolean";
import {
	audioContainerSettings,
	audioEncoderSettings,
	videoContainerSettings,
	videoEncoderPresets,
	videoEncoderSettings,
} from "../constants";
import InputOption from "./input";
import type { I18n_Key } from "../i18n";
import { getMetadata } from "../compressor/image";

export default class Options {
	private i18n;
	private exec;

	constructor(i18n: I18n, exec: Exec) {
		this.i18n = i18n;
		this.exec = exec;
	}

	public async prompt(job: Job) {
		// Unused
		// this.createOptionCategory(job, "cache", {
		// 	name: this.i18n.format("COMPRESSION_OPTIONS_CATEGORIES_CACHE"),
		// 	shown: true,
		// });
		this.createOptionCategory(job, "track", {
			name: this.i18n.format("COMPRESSION_OPTIONS_CATEGORIES_TRACK"),
			shown: false,
		});
		this.createOptionCategory(job, "basic", {
			name: this.i18n.format("COMPRESSION_OPTIONS_CATEGORIES_BASIC"),
			shown: true,
		});
		// Unused
		// this.createOptionCategory(job, "advanced", {
		// 	name: this.i18n.format("COMPRESSION_OPTIONS_CATEGORIES_ADVANCED"),
		// 	shown: false,
		// });
		this.createOption(
			job,
			"basic",
			"sizeCap",
			new NumberOption({
				name: this.i18n.format("COMPRESSION_OPTIONS_SIZE_CAP"),
				description: this.i18n.format(
					"COMPRESSION_OPTIONS_SIZE_CAP_DESC",
				),
				required: true,
				defaultValue: 10485760,
				minValue: 1,
			}),
		);
		const videoEncoderValuesArray = [];
		const videoEncoderPresetsValuesArray = [];
		const audioEncoderValuesArray = [];
		const videoFileFormatValuesArray = [];
		const audioFileFormatValuesArray = [];

		let ffprobeOut;
		switch (job.type) {
			case JobType.IMAGE:
				job.imageMetadata = await getMetadata(job.file.path);
				this.createOption(
					job,
					"basic",
					"minPixels",
					new NumberOption({
						name: this.i18n.format(
							"COMPRESSION_OPTIONS_MINIMUM_PIXELS",
						),
						description: this.i18n.format(
							"COMPRESSION_OPTIONS_MINIMUM_PIXELS_DESC",
						),
						defaultValue:
							job.imageMetadata.width * job.imageMetadata.height,
					}),
				);
				this.createOption(
					job,
					"basic",
					"qualityStep",
					new NumberOption({
						name: this.i18n.format(
							"COMPRESSION_OPTIONS_QUALITY_STEP",
						),
						description: this.i18n.format(
							"COMPRESSION_OPTIONS_QUALITY_STEP_DESC",
						),
						defaultValue: 5,
					}),
				);
				this.createOption(
					job,
					"basic",
					"maxIterations",
					new NumberOption({
						name: this.i18n.format(
							"COMPRESSION_OPTIONS_MAX_ITERATIONS",
						),
						description: this.i18n.format(
							"COMPRESSION_OPTIONS_MAX_ITERATIONS_DESC",
						),
						defaultValue: 50,
					}),
				);

				await this.showPrompts(
					job,
					this.i18n.format(
						"COMPRESSION_OPTIONS_TITLE",
						job.file.parsed.base,
					),
				);
				return true;
			case JobType.VIDEO:
			case JobType.AUDIO:
				ffprobeOut = await this.exec.execWithArgs("ffprobe", [
					"-v",
					"error",
					"-show_format",
					"-show_streams",
					"-print_format",
					"json",
					job.file.path.replace(/\\/g, "/"),
				]);
				job.probeDataRaw = ffprobeOut.stdout;
				job.probeData = JSON.parse(ffprobeOut.stdout);
				if (job.probeData === undefined) {
					throw new Error("No FFprobe data!");
				}
				console.log(JSON.stringify(job.probeData, undefined, 2));

				this.createOption(
					job,
					"basic",
					"stripVideo",
					new BooleanOption({
						name: this.i18n.format(
							"COMPRESSION_OPTIONS_STRIP_VIDEO",
						),
						description: this.i18n.format(
							"COMPRESSION_OPTIONS_STRIP_VIDEO_DESC",
						),
						defaultValue: false,
						shouldDisplay: (job) => job.type === JobType.VIDEO,
					}),
				);
				this.createOption(
					job,
					"basic",
					"stripAudio",
					new BooleanOption({
						name: this.i18n.format(
							"COMPRESSION_OPTIONS_STRIP_AUDIO",
						),
						description: this.i18n.format(
							"COMPRESSION_OPTIONS_STRIP_AUDIO_DESC",
						),
						defaultValue: false,
						shouldDisplay: (job) =>
							job.type === JobType.VIDEO &&
							job.options.basic.stripVideo !== true,
					}),
				);
				this.createOption(
					job,
					"basic",
					"sendAsVideo",
					new BooleanOption({
						name: this.i18n.format(
							"COMPRESSION_OPTIONS_SEND_AS_VIDEO",
						),
						description: this.i18n.format(
							"COMPRESSION_OPTIONS_SEND_AS_VIDEO_DESC",
						),
						defaultValue: false,
						shouldDisplay: (job) =>
							job.type === JobType.AUDIO ||
							(job.type === JobType.VIDEO &&
								job.options.basic.stripVideo === true),
					}),
				);

				for (const name in videoEncoderSettings) {
					videoEncoderValuesArray.push({
						value: name,
						text: name,
					});
				}
				job.probeData.streams.forEach((v, i) => {
					switch (v.codec_type) {
						case "video":
							job.videoTrackIds.push(i);
							break;
						case "audio":
							job.audioTrackIds.push(i);
							break;
						case "subtitle":
							job.subtitleTrackIds.push(i);
							break;
						default:
							job.otherTrackIds.push(i);
							break;
					}
				});
				if (job.videoTrackIds.length > 0) {
					let defaultTrack = job.videoTrackIds[0] as number;
					let foundDefaultTrack = false;
					const trackDescriptions = [];
					job.videoTrackIds = job.videoTrackIds.filter((id) => {
						if (
							job.probeData?.streams[id]?.disposition
								?.attached_pic
						)
							return false;
						return true;
					});
					for (const i of job.videoTrackIds) {
						const stream = job.probeData.streams[i] as Stream;
						const trackDescription = [];
						if (
							stream.tags &&
							stream.tags.language &&
							stream.tags.language != "und"
						)
							trackDescription.push(stream.tags.language);
						if (stream.tags && stream.tags.title)
							trackDescription.push(stream.tags.title);
						trackDescriptions.push({
							value: String(i),
							text: this.i18n.format(
								"COMPRESSION_OPTIONS_VIDEO_TRACK_INFO",
								i,
								stream.codec_name.toUpperCase(),
								stream.coded_width,
								stream.coded_height,
							),
							...(trackDescription.length > 0
								? {
										description:
											trackDescription.join(": "),
									}
								: {}),
						});
						if (!foundDefaultTrack && stream.disposition.default) {
							foundDefaultTrack = true;
							defaultTrack = i;
						}
					}
					job.defaultVideoTrack = defaultTrack;
					if (job.videoTrackIds.length > 1) {
						this.createOption(
							job,
							"track",
							"videoTrack",
							new SelectOption({
								name: this.i18n.format(
									"COMPRESSION_OPTIONS_VIDEO_TRACK",
								),
								defaultValue: String(defaultTrack),
								options: trackDescriptions,
								shouldDisplay: (job) =>
									job.type === JobType.VIDEO &&
									job.options.basic.stripVideo !== true,
								transform: (value) => {
									if (value === undefined) {
										return value;
									}
									return Number.parseInt(value);
								},
							}),
						);
					} else {
						// eslint-disable-next-line @typescript-eslint/no-explicit-any
						(job.options.track as any).videoTrack =
							job.defaultVideoTrack;
					}
				}
				if (job.audioTrackIds.length > 0) {
					let defaultTrack = job.audioTrackIds[0] as number;
					let foundDefaultTrack = false;
					const trackDescriptions = [];
					for (const i of job.audioTrackIds) {
						const stream = job.probeData.streams[i] as Stream;
						const trackDescription = [];
						if (
							stream.tags &&
							stream.tags.language &&
							stream.tags.language != "und"
						)
							trackDescription.push(stream.tags.language);
						if (stream.tags && stream.tags.title)
							trackDescription.push(stream.tags.title);
						trackDescriptions.push({
							value: String(i),
							text: this.i18n.format(
								"COMPRESSION_OPTIONS_AUDIO_TRACK_INFO",
								i,
								stream.codec_name.toUpperCase(),
								stream.channel_layout
									? stream.channel_layout
									: stream.channels,
							),
							...(trackDescription.length > 0
								? {
										description:
											trackDescription.join(": "),
									}
								: {}),
						});
						if (!foundDefaultTrack && stream.disposition.default) {
							foundDefaultTrack = true;
							defaultTrack = i;
						}
					}
					job.defaultAudioTrack = defaultTrack;
					if (job.audioTrackIds.length > 1) {
						this.createOption(
							job,
							"track",
							"audioTrack",
							new SelectOption({
								name: this.i18n.format(
									"COMPRESSION_OPTIONS_AUDIO_TRACK",
								),
								defaultValue: String(defaultTrack),
								options: trackDescriptions,
								shouldDisplay: (job) =>
									job.type === JobType.AUDIO ||
									(job.type === JobType.VIDEO &&
										job.options.basic.stripAudio !== true),
								transform: (value) => {
									if (value === undefined) {
										return value;
									}
									return Number.parseInt(value);
								},
							}),
						);
					} else {
						// eslint-disable-next-line @typescript-eslint/no-explicit-any
						(job.options.track as any).audioTrack =
							job.defaultAudioTrack;
					}
				}
				if (job.subtitleTrackIds.length > 0) {
					let defaultTrack = job.subtitleTrackIds[0] as number;
					let foundDefaultTrack = false;
					const trackDescriptions = [];
					for (const i of job.subtitleTrackIds) {
						const stream = job.probeData.streams[i] as Stream;
						const trackDescription = [];
						if (
							stream.tags &&
							stream.tags.language &&
							stream.tags.language != "und"
						)
							trackDescription.push(stream.tags.language);
						if (stream.tags && stream.tags.title)
							trackDescription.push(stream.tags.title);
						trackDescriptions.push({
							value: String(i),
							text: this.i18n.format(
								"COMPRESSION_OPTIONS_SUBTITLE_TRACK_INFO",
								i,
								stream.codec_name.toUpperCase(),
							),
							...(trackDescription.length > 0
								? {
										description:
											trackDescription.join(": "),
									}
								: {}),
						});
						if (!foundDefaultTrack && stream.disposition.default) {
							foundDefaultTrack = true;
							defaultTrack = i;
						}
					}
					job.defaultSubtitleTrack = defaultTrack;
					if (job.subtitleTrackIds.length > 1) {
						this.createOption(
							job,
							"track",
							"subtitleTrack",
							new SelectOption({
								name: this.i18n.format(
									"COMPRESSION_OPTIONS_SUBTITLE_TRACK",
								),
								defaultValue: String(defaultTrack),
								options: trackDescriptions,
								shouldDisplay: (job) =>
									job.type === JobType.VIDEO &&
									job.options.basic.stripVideo !== true,
								transform: (value) => {
									if (value === undefined) {
										return value;
									}
									return Number.parseInt(value);
								},
							}),
						);
					} else {
						// eslint-disable-next-line @typescript-eslint/no-explicit-any
						(job.options.track as any).subtitleTrack =
							job.defaultSubtitleTrack;
					}
					this.createOption(
						job,
						"track",
						"burnSubtitles",
						new BooleanOption({
							name: this.i18n.format(
								"COMPRESSION_OPTIONS_BURN_SUBTITLES",
							),
							description: this.i18n.format(
								"COMPRESSION_OPTIONS_BURN_SUBTITLES_DESC",
							),
							defaultValue: false,
							shouldDisplay: (job) =>
								job.type === JobType.VIDEO &&
								job.options.basic.stripVideo !== true,
						}),
					);
				}
				this.createOption(
					job,
					"basic",
					"videoEncoder",
					new SelectOption({
						name: this.i18n.format(
							"COMPRESSION_OPTIONS_VIDEO_ENCODER",
						),
						defaultValue: "libx264",
						options: videoEncoderValuesArray,
						shouldDisplay: (job) =>
							job.type === JobType.VIDEO &&
							job.options.basic.stripVideo !== true,
					}),
				);
				for (const [preset, lang] of Object.entries(
					videoEncoderPresets,
				)) {
					videoEncoderPresetsValuesArray.push({
						value: preset,
						text: this.i18n.format(lang as I18n_Key),
					});
				}
				for (const name in audioEncoderSettings) {
					audioEncoderValuesArray.push({
						value: name,
						text: name,
					});
				}
				this.createOption(
					job,
					"basic",
					"videoEncoderPreset",
					new SelectOption({
						name: this.i18n.format(
							"COMPRESSION_OPTIONS_VIDEO_ENCODER_PRESET",
						),
						defaultValue: "balanced",
						options: videoEncoderPresetsValuesArray,
						shouldDisplay: (job) =>
							job.type === JobType.VIDEO &&
							job.options.basic.stripVideo !== true,
					}),
				);
				this.createOption(
					job,
					"basic",
					"maxHeight",
					new NumberOption({
						name: this.i18n.format(
							"COMPRESSION_OPTIONS_MAX_HEIGHT",
						),
						minValue: 0,
						defaultValue: parseInt(
							job.probeData.streams[
								// eslint-disable-next-line @typescript-eslint/no-explicit-any
								(job.options.track as any).videoTrack
							]?.height ?? "1080",
						),
						maxValue: parseInt(
							job.probeData.streams[
								// eslint-disable-next-line @typescript-eslint/no-explicit-any
								(job.options.track as any).videoTrack
							]?.height ?? "1080",
						),
						shouldDisplay: (job) =>
							job.type === JobType.VIDEO &&
							job.options.basic.stripVideo !== true,
					}),
				);
				this.createOption(
					job,
					"basic",
					"maxFps",
					new NumberOption({
						name: this.i18n.format("COMPRESSION_OPTIONS_MAX_FPS"),
						minValue: 0,
						defaultValue: 60,
						shouldDisplay: (job) =>
							job.type === JobType.VIDEO &&
							job.options.basic.stripVideo !== true,
					}),
				);
				this.createOption(
					job,
					"basic",
					"interlace",
					new BooleanOption({
						name: this.i18n.format(
							"COMPRESSION_OPTIONS_INTERLACE_VIDEO",
						),
						description: this.i18n.format(
							"COMPRESSION_OPTIONS_INTERLACE_VIDEO_DESC",
						),
						defaultValue: false,
						shouldDisplay: (job) =>
							job.type === JobType.VIDEO &&
							job.options.basic.stripVideo !== true,
					}),
				);
				this.createOption(
					job,
					"basic",
					"deinterlace",
					new BooleanOption({
						name: this.i18n.format(
							"COMPRESSION_OPTIONS_DEINTERLACE_VIDEO",
						),
						description: this.i18n.format(
							"COMPRESSION_OPTIONS_DEINTERLACE_VIDEO_DESC",
						),
						defaultValue: false,
						shouldDisplay: (job) =>
							job.type === JobType.VIDEO &&
							job.options.basic.stripVideo !== true &&
							job.options.basic.interlace !== true,
					}),
				);
				this.createOption(
					job,
					"basic",
					"startTimestamp",
					new InputOption({
						name: this.i18n.format(
							"COMPRESSION_OPTIONS_STARTING_TIMESTAMP",
						),
						required: false,
						defaultValue: "",
						validator: (value) => {
							if (value.length === 0) {
								return true;
							}
							for (const [index, val] of value
								.split(":")
								.entries())
								if (index > 2 || Number.isNaN(parseFloat(val)))
									return false;
							return true;
						},
					}),
				);
				this.createOption(
					job,
					"basic",
					"endTimestamp",
					new InputOption({
						name: this.i18n.format(
							"COMPRESSION_OPTIONS_ENDING_TIMESTAMP",
						),
						required: false,
						defaultValue: "",
						validator: (value) => {
							if (value.length === 0) {
								return true;
							}
							for (const [index, val] of value
								.split(":")
								.entries())
								if (index > 2 || Number.isNaN(parseFloat(val)))
									return false;
							return true;
						},
					}),
				);
				this.createOption(
					job,
					"basic",
					"audioEncoder",
					new SelectOption({
						name: this.i18n.format(
							"COMPRESSION_OPTIONS_AUDIO_ENCODER",
						),
						defaultValue: "aac",
						options: audioEncoderValuesArray,
						shouldDisplay: (job) =>
							job.type === JobType.AUDIO ||
							(job.type === JobType.VIDEO &&
								job.options.basic.stripAudio !== true),
					}),
				);
				for (const name in videoContainerSettings) {
					videoFileFormatValuesArray.push({
						value: name,
						text: name,
					});
				}
				this.createOption(
					job,
					"basic",
					"videoFileFormat",
					new SelectOption({
						name: this.i18n.format(
							"COMPRESSION_OPTIONS_FILE_FORMAT",
						),
						defaultValue: "mp4",
						options: videoFileFormatValuesArray,
						shouldDisplay: (job) =>
							job.type === JobType.VIDEO &&
							job.options.basic.stripVideo !== true,
					}),
				);
				for (const name in audioContainerSettings) {
					audioFileFormatValuesArray.push({
						value: name,
						text: name,
					});
				}
				this.createOption(
					job,
					"basic",
					"audioFileFormat",
					new SelectOption({
						name: this.i18n.format(
							"COMPRESSION_OPTIONS_FILE_FORMAT",
						),
						defaultValue: "m4a",
						options: audioFileFormatValuesArray,
						shouldDisplay: (job) =>
							(job.type === JobType.AUDIO &&
								job.options.basic.sendAsVideo !== true) ||
							(job.type === JobType.VIDEO &&
								job.options.basic.stripVideo === true &&
								job.options.basic.sendAsVideo !== true),
					}),
				);
				this.createOption(
					job,
					"basic",
					"autoCrop",
					new BooleanOption({
						name: this.i18n.format("COMPRESSION_OPTIONS_AUTO_CROP"),
						description: this.i18n.format(
							"COMPRESSION_OPTIONS_AUTO_CROP_DESC",
						),
						defaultValue: false,
						shouldDisplay: (job) =>
							job.type === JobType.VIDEO &&
							job.options.basic.stripVideo !== true,
					}),
				);
				this.createOption(
					job,
					"basic",
					"normalizeAudio",
					new BooleanOption({
						name: this.i18n.format(
							"COMPRESSION_OPTIONS_NORMALIZE_AUDIO",
						),
						description: this.i18n.format(
							"COMPRESSION_OPTIONS_NORMALIZE_AUDIO_DESC",
						),
						defaultValue: false,
						shouldDisplay: (job) =>
							job.type === JobType.AUDIO ||
							(job.type === JobType.VIDEO &&
								job.options.basic.stripAudio !== true),
					}),
				);

				await this.showPrompts(
					job,
					this.i18n.format(
						"COMPRESSION_OPTIONS_TITLE",
						job.file.parsed.base,
					),
				);
				return true;
		}
		return false;
	}

	private async showPrompts(job: Job, _title: string) {
		for (const [categoryName, _category] of Object.entries(
			job.optionsCategories,
		)) {
			//TODO Handle categories
			for (const option of job.optionsPrompts[categoryName] as {
				option: Option<unknown>;
				name: string;
			}[]) {
				// eslint-disable-next-line @typescript-eslint/no-explicit-any
				(job.options[categoryName as keyof Job["options"]] as any)[
					option.name
				] = await option.option.prompt(job);
			}
		}
	}

	private createOptionCategory(
		job: Job,
		name: string,
		category: OptionCategory,
	) {
		job.optionsCategories[name] = category;
		job.optionsPrompts[name] = [];
		// job.options[name as keyof Job["options"]] = {};
	}

	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	private createOption<T extends Option<any>>(
		job: Job,
		category: string,
		name: string,
		option: T,
	) {
		if (!job.optionsPrompts[category]) {
			console.error(
				`Option ${name} cannot be added as category ${category} does not exist!`,
			);
			return;
		}
		job.optionsPrompts[category].push({ name: name, option: option });
	}
}
