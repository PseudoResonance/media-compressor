export type Filter =
	| string
	| {
			inputs: string[];
			filter: string;
			outputs: string[];
	  };

export function joinFilters(
	filters: Filter[],
	complex: boolean,
	streamIndex: number,
	filterType: "a" | "v",
) {
	if (filters.length === 0) {
		return [];
	}
	if (!complex) {
		return [`-filter:${filterType}`, filters.join(",")];
	} else {
		const filtersProcessed = filters.map((filt, i) => {
			if (typeof filt === "string" || filt instanceof String) {
				return `${i == 0 ? `[0:${streamIndex}]` : `[F${i - 1}]`}${filt}${i === filters.length - 1 ? "[out]" : `[F${i}]`}`;
			} else {
				const inputs = filt.inputs.map((input) => {
					if (input.length === 0) {
						return i === 0 ? `[0:${streamIndex}]` : `[F${i - 1}]`;
					}
				});
				const outputs = filt.outputs.map((output) => {
					if (output.length === 0) {
						return i === filters.length - 1 ? "[out]" : `[F${i}]`;
					}
				});
				return `${inputs.join("")}${filt.filter}${outputs.join("")}`;
			}
		});
		return ["-filter_complex", filtersProcessed.join(",")];
	}
}

export function parseTime(time: string) {
	const split = time.split(":");
	let final = 0;
	for (const [index, val] of split.entries())
		final +=
			Math.pow(60, split.length - (index + 1)) *
			(index + 1 == split.length ? parseFloat(val) : parseInt(val));
	return final;
}

export function handleStartEndTimes(
	startTime: number,
	endTime: number,
	duration: number,
) {
	let duration_ = duration;
	let startSeconds = startTime;
	if (startSeconds < 0 || isNaN(startSeconds) || startSeconds >= duration_)
		startSeconds = 0;
	let endSeconds = endTime - startSeconds;
	if (endSeconds <= 0 || isNaN(endSeconds) || endSeconds > duration_)
		endSeconds = -1;
	duration_ = endSeconds > 0 ? endSeconds : duration - startSeconds;
	if (duration_ <= 0) duration_ = duration;
	return {
		startSeconds: startSeconds,
		endSeconds: endSeconds,
		duration: duration_,
	};
}
