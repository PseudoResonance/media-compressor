type AudioEncoders = "aac" | "libmp3lame" | "libopus";
type VideoEncoders = "libx264" | "libvpx-vp9"; // | "libsvtav1";

// Video container settings
export const videoContainerSettings = {
	mkv: {
		containerFormat: "matroska",
		fileTypeExtension: "webm",
	},
	mp4: {
		containerFormat: "mp4",
		fileTypeExtension: "mp4",
	},
};

export const videoEncoderSettings: Record<
	VideoEncoders,
	{
		encoderPresets: Record<
			keyof typeof videoEncoderPresets,
			{
				audioFilePercent: number;
				videoHeightCapFunction: (bitrate: number) => number | undefined;
			}
		>;
		videoBitrateFunction: (bitrate: number) => number;
		videoBitrateFlagsFunction: (bitrate: number) => string[];
		encoderFlags: string[];
		defaultContainer: keyof typeof videoContainerSettings;
		defaultAudioEncoder: AudioEncoders;
		multipass: boolean;
	}
> = {
	libx264: {
		encoderPresets: {
			preserveVideo: {
				audioFilePercent: 0.019,
				videoHeightCapFunction: (bitrate: number) => {
					if (bitrate < 102400) return 144;
					else if (bitrate < 204800) return 240;
					else if (bitrate < 512000) return 360;
					else if (bitrate < 870400) return 480;
					else if (bitrate < 1280000) return 720;
					else if (bitrate < 2560000) return 1080;
					else if (bitrate < 6144000) return 1440;
					else if (bitrate < 10240000) return 2160;
				},
			},
			balanced: {
				audioFilePercent: 0.032,
				videoHeightCapFunction: (bitrate: number) => {
					if (bitrate < 102400) return 144;
					else if (bitrate < 204800) return 240;
					else if (bitrate < 512000) return 360;
					else if (bitrate < 870400) return 480;
					else if (bitrate < 1280000) return 720;
					else if (bitrate < 2560000) return 1080;
					else if (bitrate < 6144000) return 1440;
					else if (bitrate < 10240000) return 2160;
				},
			},
			preserveAudio: {
				audioFilePercent: 0.044,
				videoHeightCapFunction: (bitrate: number) => {
					if (bitrate < 102400) return 144;
					else if (bitrate < 204800) return 240;
					else if (bitrate < 512000) return 360;
					else if (bitrate < 870400) return 480;
					else if (bitrate < 1280000) return 720;
					else if (bitrate < 2560000) return 1080;
					else if (bitrate < 6144000) return 1440;
					else if (bitrate < 10240000) return 2160;
				},
			},
		},
		encoderFlags: [],
		defaultContainer: "mp4",
		defaultAudioEncoder: "aac",
		videoBitrateFunction: (bitrate) => {
			return bitrate;
		},
		videoBitrateFlagsFunction: (bitrate) => {
			return [
				"-b:v",
				bitrate.toString(),
				"-maxrate",
				bitrate.toString(),
				"-bufsize",
				(bitrate / 2).toString(),
			];
		},
		multipass: true,
	},
	"libvpx-vp9": {
		encoderPresets: {
			preserveVideo: {
				audioFilePercent: 0.03,
				videoHeightCapFunction: (bitrate: number) => {
					if (bitrate < 51200) return 144;
					else if (bitrate < 102400) return 240;
					else if (bitrate < 256000) return 360;
					else if (bitrate < 435200) return 480;
					else if (bitrate < 640000) return 720;
					else if (bitrate < 1280000) return 1080;
					else if (bitrate < 3072000) return 1440;
					else if (bitrate < 5120000) return 2160;
				},
			},
			balanced: {
				audioFilePercent: 0.05,
				videoHeightCapFunction: (bitrate: number) => {
					if (bitrate < 51200) return 144;
					else if (bitrate < 102400) return 240;
					else if (bitrate < 256000) return 360;
					else if (bitrate < 435200) return 480;
					else if (bitrate < 640000) return 720;
					else if (bitrate < 1280000) return 1080;
					else if (bitrate < 3072000) return 1440;
					else if (bitrate < 5120000) return 2160;
				},
			},
			preserveAudio: {
				audioFilePercent: 0.1,
				videoHeightCapFunction: (bitrate: number) => {
					if (bitrate < 51200) return 144;
					else if (bitrate < 102400) return 240;
					else if (bitrate < 256000) return 360;
					else if (bitrate < 435200) return 480;
					else if (bitrate < 640000) return 720;
					else if (bitrate < 1280000) return 1080;
					else if (bitrate < 3072000) return 1440;
					else if (bitrate < 5120000) return 2160;
				},
			},
		},
		encoderFlags: ["-row-mt", "1"],
		defaultContainer: "mkv",
		defaultAudioEncoder: "libopus",
		videoBitrateFunction: (bitrate) => {
			return bitrate * 0.925;
		},
		videoBitrateFlagsFunction: (bitrate) => {
			return [
				"-b:v",
				bitrate.toString(),
				"-maxrate",
				bitrate.toString(),
				"-bufsize",
				(bitrate / 2).toString(),
			];
		},
		multipass: true,
	},
	// libsvtav1: {
	// 	encoderPresets: {
	// 		preserveVideo: {
	// 			audioFilePercent: 0.03,
	// 			videoHeightCapFunction: (bitrate: number) => {
	// 				if (bitrate < 51200) return 144;
	// 				else if (bitrate < 102400) return 240;
	// 				else if (bitrate < 256000) return 360;
	// 				else if (bitrate < 435200) return 480;
	// 				else if (bitrate < 640000) return 720;
	// 				else if (bitrate < 1280000) return 1080;
	// 				else if (bitrate < 3072000) return 1440;
	// 				else if (bitrate < 5120000) return 2160;
	// 			},
	// 		},
	// 		balanced: {
	// 			audioFilePercent: 0.05,
	// 			videoHeightCapFunction: (bitrate: number) => {
	// 				if (bitrate < 51200) return 144;
	// 				else if (bitrate < 102400) return 240;
	// 				else if (bitrate < 256000) return 360;
	// 				else if (bitrate < 435200) return 480;
	// 				else if (bitrate < 640000) return 720;
	// 				else if (bitrate < 1280000) return 1080;
	// 				else if (bitrate < 3072000) return 1440;
	// 				else if (bitrate < 5120000) return 2160;
	// 			},
	// 		},
	// 		preserveAudio: {
	// 			audioFilePercent: 0.1,
	// 			videoHeightCapFunction: (bitrate: number) => {
	// 				if (bitrate < 51200) return 144;
	// 				else if (bitrate < 102400) return 240;
	// 				else if (bitrate < 256000) return 360;
	// 				else if (bitrate < 435200) return 480;
	// 				else if (bitrate < 640000) return 720;
	// 				else if (bitrate < 1280000) return 1080;
	// 				else if (bitrate < 3072000) return 1440;
	// 				else if (bitrate < 5120000) return 2160;
	// 			},
	// 		},
	// 	},
	// 	encoderFlags: [],
	// 	defaultContainer: "mkv",
	// 	defaultAudioEncoder: "libopus",
	// 	videoBitrateFunction: (bitrate) => {
	// 		return bitrate;
	// 	},
	// 	videoBitrateFlagsFunction: (bitrate) => {
	// 		return [
	// 			"-svtav1-params",
	// 			`crf=36:mbr=${bitrate * 1.1}`,
	// 			"-bufsize",
	// 			(bitrate / 2).toString(),
	// 		];
	// 	},
	// 	multipass: false,
	// },
};

export const videoEncoderPresets = {
	preserveVideo: "COMPRESSION_OPTIONS_VIDEO_ENCODER_PRESET_PRESERVE_VIDEO",
	balanced: "COMPRESSION_OPTIONS_VIDEO_ENCODER_PRESET_BALANCED",
	preserveAudio: "COMPRESSION_OPTIONS_VIDEO_ENCODER_PRESET_PRESERVE_AUDIO",
};

// Audio container settings
export const audioContainerSettings = {
	m4a: {
		containerFormat: "ipod",
		fileTypeExtension: "m4a",
	},
	mp3: {
		containerFormat: "mp3",
		fileTypeExtension: "mp3",
	},
	opus: {
		containerFormat: "opus",
		fileTypeExtension: "opus",
	},
};

// Default audio encoder settings
export const audioEncoderSettings: Record<
	AudioEncoders,
	{
		encoderOptions: {
			bitDepthFunction: (
				bitrate: number,
				numChannels: number,
				bitDepth: number,
			) => number | null;
			numChannelsFunction: (
				bitrate: number,
				numChannels: number,
			) => number;
			bitRateMinClampFunction: (bitrate: number) => number;
			bitRateMinClampVideoFunction: (bitrate: number) => number;
			bitRateMaxClampFunction: (
				bitrate: number,
				numChannels: number,
			) => number;
		};
		encoderFlags: string[];
		defaultContainer: keyof typeof audioContainerSettings;
		defaultVideoContainer: keyof typeof videoContainerSettings;
	}
> = {
	aac: {
		encoderOptions: {
			bitDepthFunction: (
				bitrate: number,
				numChannels: number,
				bitDepth: number,
			) => {
				if (bitrate / numChannels < 45000) return 16;
				else if (!bitDepth) return null;
				else if (bitrate / numChannels < 90000) return 24;
				return null;
			},
			numChannelsFunction: (bitrate: number, numChannels: number) => {
				if (!numChannels) return 1;
				if (bitrate / numChannels < 70000) {
					if (Math.floor(bitrate / 45000) > 2) return 2;
					else return 1;
				}
				return numChannels;
			},
			bitRateMinClampFunction: (bitrate: number) => {
				return bitrate;
			},
			bitRateMinClampVideoFunction: (bitrate: number) => {
				if (bitrate < 20480) return 20480;
				return bitrate;
			},
			bitRateMaxClampFunction: (
				bitrate: number,
				_numChannels: number,
			) => {
				return bitrate;
			},
		},
		encoderFlags: [],
		defaultContainer: "m4a",
		defaultVideoContainer: "mp4",
	},
	libmp3lame: {
		encoderOptions: {
			bitDepthFunction: (
				bitrate: number,
				numChannels: number,
				bitDepth: number,
			) => {
				if (bitrate / numChannels < 45000) return 16;
				else if (!bitDepth) return null;
				else if (bitrate / numChannels < 90000) return 24;
				return null;
			},
			numChannelsFunction: (bitrate: number, numChannels: number) => {
				if (!numChannels) return 1;
				if (bitrate / numChannels < 70000) {
					if (Math.floor(bitrate / 45000) > 2) return 2;
					else return 1;
				}
				return numChannels;
			},
			bitRateMinClampFunction: (bitrate: number) => {
				return bitrate;
			},
			bitRateMinClampVideoFunction: (bitrate: number) => {
				if (bitrate < 20480) return 20480;
				return bitrate;
			},
			bitRateMaxClampFunction: (
				bitrate: number,
				_numChannels: number,
			) => {
				return bitrate;
			},
		},
		encoderFlags: [],
		defaultContainer: "mp3",
		defaultVideoContainer: "mkv",
	},
	libopus: {
		encoderOptions: {
			bitDepthFunction: (
				bitrate: number,
				numChannels: number,
				bitDepth: number,
			) => {
				if (bitrate / numChannels < 30000) return 16;
				else if (!bitDepth) return null;
				else if (bitrate / numChannels < 60000) return 24;
				return null;
			},
			numChannelsFunction: (bitrate: number, numChannels: number) => {
				if (!numChannels) return 1;
				if (bitrate / numChannels < 50000) {
					if (Math.floor(bitrate / 30000) > 2) return 2;
					else return 1;
				}
				return numChannels;
			},
			bitRateMinClampFunction: (bitrate: number) => {
				if (bitrate < 500) return 500;
				return bitrate;
			},
			bitRateMinClampVideoFunction: (bitrate: number) => {
				if (bitrate < 10240) return 10240;
				return bitrate;
			},
			bitRateMaxClampFunction: (bitrate: number, numChannels: number) => {
				if (bitrate * numChannels > 256000) return 256000;
				return bitrate;
			},
		},
		encoderFlags: [],
		defaultContainer: "opus",
		defaultVideoContainer: "mkv",
	},
};

// Subtitle information
export const imageSubtitleFormats = [
	"hdmv_pgs_subtitle",
	"dvdsub",
	"dvd_subtitle",
];

// Color primaries that will be detected as HDR and will be tonemapped
export const hdrColorPrimaries = ["bt2020"];

// Various regex patterns
export const regexPatternTime = /time=(\d+:\d+:\d+.\d+)/;
export const regexPatternCrop = /crop=(\d+:\d+:\d+:\d+)/;
export const regexPatternProgress = /Progress: (\d{1,3})%/;
export const regexPatternReplayGain = /[^\d+-.]/g;
